// The microphone, and what it hears on its way to the server. Every few seconds go out by themselves and are sent until
// they arrive, so a lost connection, a locked phone or a page that is thrown away costs little or nothing. Where a phone
// takes the microphone away (a call, another app), it is asked for again as the page is looked at, and goes on as the
// next part of the same recording.
import { PAGE_SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { type Item, type Left, type Order, PATH, type Ready, type Returned, type Why, type Written } from "./route.ts";
import { lendMicrophone, takeMicrophone } from "./voice/one-microphone.ts";

/** Every so often a piece goes out. */
const PIECE_MS = 3000;
/** A microphone that something else has is asked for again so often, while the page is looked at. */
const AGAIN_MS = 3000;
/** Quieter than this nobody speaks: the hiss of a microphone alone. */
const HISS = 0.06;
/** Speech needs no more, and a phone's connection may be thin. */
const BITS = 32_000;
/** What a page may still have on its way as it is closed is 64 KB, in all. */
const LASTS = 30_000;
const TYPES = ["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm"];

export type Trouble = "blocked" | "noMicrophone" | "insecure" | "setup" | "gone" | "broken";
export type State =
	| { readonly kind: "asking" }
	/** `quiet`: the phone keeps the microphone to itself for now. */
	| { readonly kind: "recording"; readonly quiet: boolean }
	/** Said before and never written down, waiting for a word on it. `why`: it was to be sent, and wasn't. */
	| { readonly kind: "left"; readonly seconds: number; readonly why?: Why; readonly missing?: string }
	/** Not wanted, and still there for as long as a person may think again. */
	| { readonly kind: "discarded" }
	/** `sends`: its words are sent as soon as they are here. */
	| { readonly kind: "writing"; readonly sends: boolean }
	/** The server's to write down and send, once it has all of it. */
	| { readonly kind: "handed" }
	/** `kept`: what was said is there for another try. `missing`: what isn't installed. */
	| {
			readonly kind: "failed";
			readonly why: Trouble;
			readonly kept: boolean;
			readonly sends: boolean;
			readonly missing?: string;
	  }
	| { readonly kind: "over" };

/** How long a word on nothing stands. */
export const SAID_MS = 4000;
/** So long a person may think again. */
export const UNDO_MS = 8000;
/** Shorter than this nothing was said that anybody would want back. */
export const WORTH_S = 1;
/** Where there is no recording. */
const OVER: State = { kind: "over" };
export const NEVER = { read: (): State => OVER, subscribe: () => () => {} };

/** The one that has the microphone, or had it last. */
let live: Recording | undefined;
lendMicrophone(() => void live?.leave());

type Piece = { readonly part: number; readonly n: number; readonly sound: Blob };
/** Safari's say in how a page's sound goes with the phone's. */
type AudioSession = { type: string };

/** What a request of this page carries, to be its person's. */
export const signedIn = () => ({ Authorization: `Bearer ${sessionStorage.getItem(PAGE_SIGN_IN_STORAGE)}` });
/** Asks the server as the person of this page; `undefined`: no answer came. */
const ask = (path: string, how: RequestInit = {}): Promise<Response | undefined> =>
	fetch(`${PATH}${path}`, {
		...how,
		headers: signedIn(),
	}).catch(() => undefined);
/** Asked again it would say the same. */
const refused = (answer: Response | undefined) => answer !== undefined && answer.status >= 400 && answer.status < 500;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** This page, among a person's others. */
const ME = crypto.randomUUID();

/** Has the server send the recording `id` as `order` says, asked until it says something; `false`: it won't. */
export async function tell(id: string, order: Order): Promise<boolean> {
	const body = JSON.stringify(order);
	for (let tries = 0; ; tries++) {
		const answer = await ask(`/${id}/send`, { method: "POST", body, keepalive: tries === 0 && body.length < LASTS });
		if (answer?.ok) return true;
		if (refused(answer)) return false;
		await pause(1000);
	}
}

/** Has the recording `id` not sent, if it wasn't yet: then it comes back. */
export const undo = (id: string): void => void ask(`/${id}/back`, { method: "POST" });

/** What was typed around the recording `id`, which came back; `null`: another page has it. */
export async function takeBack(id: string): Promise<Returned["order"]> {
	for (let tries = 0; tries < 5; tries++) {
		const answer = await ask(`/${id}/back?by=${ME}`, { method: "POST" });
		if (answer?.ok) return ((await answer.json()) as Returned).order;
		if (refused(answer)) return null;
		await pause(1000);
	}
	return null;
}

export class Recording {
	readonly place: string;
	readonly id: string;
	/** What was put into the message for it, each as it went in: dropped with it, and brought back. */
	quotes: readonly string[] = [];
	readonly #listeners = new Set<() => void>();
	readonly #waiting: Piece[] = [];
	#state: State = { kind: "asking" };
	#sending: Promise<void> | undefined;
	#stream: MediaStream | undefined;
	#recorder: MediaRecorder | undefined;
	#part = -1;
	/** Of all its parts. */
	#pieces = 0;
	#sound: AudioContext | undefined;
	#ear: AnalyserNode | undefined;
	#samples = new Float32Array(1024);
	#awake: WakeLockSentinel | undefined;
	/** Time heard before now, and since when it is heard. */
	#before = 0;
	#since: number | undefined;
	#asks = false;
	#voice = false;

	constructor(place: string, id: string = crypto.randomUUID()) {
		this.place = place;
		this.id = id;
	}

	/** One that an earlier page began. */
	static async leftAt(place: string): Promise<Recording | undefined> {
		const answer = await ask(`?place=${encodeURIComponent(place)}`);
		const left = answer?.ok ? ((await answer.json()) as Left) : null;
		if (left === null) return undefined;
		const recording = new Recording(place, left.id);
		recording.#before = left.seconds * 1000;
		recording.#state = { kind: "left", seconds: left.seconds };
		return recording;
	}

	/** One that was to be sent and came back. */
	static back({ id, place, seconds, why, missing }: Item): Recording {
		const recording = new Recording(place, id);
		recording.#before = seconds * 1000;
		recording.keep(why, missing);
		return recording;
	}

	readonly read = (): State => this.#state;
	readonly subscribe = (listener: () => void): (() => void) => {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	};

	get seconds(): number {
		return (this.#before + (this.#since === undefined ? 0 : Date.now() - this.#since)) / 1000;
	}

	/** Whether anybody was heard yet; a locked phone may not let it be known, which counts as heard. */
	get voice(): boolean {
		return this.#voice || this.#sound?.state !== "running";
	}

	/** How loud it is now, 0 to 1. */
	get level(): number {
		if (this.#ear === undefined || this.#since === undefined) return 0;
		this.#ear.getFloatTimeDomainData(this.#samples);
		let sum = 0;
		for (const sample of this.#samples) sum += sample * sample;
		// A quiet voice is seen as well as a loud one.
		const level = Math.min(1, Math.sqrt(Math.sqrt(sum / this.#samples.length)) * 1.6);
		if (level > HISS) this.#voice = true;
		return level;
	}

	async start(): Promise<void> {
		// Begun somewhere else in Pi: that one waits there. Voice mode ends.
		takeMicrophone();
		live = this;
		if (navigator.mediaDevices === undefined) return this.#fail("insecure");
		document.addEventListener("visibilitychange", this.#looked);
		void this.#ready();
		await this.#listen();
	}

	/** Told before anybody speaks for nothing. An answer that doesn't come stops nobody. */
	async #ready(): Promise<void> {
		const answer = await ask("/ready");
		const missing = answer?.ok ? ((await answer.json()) as Ready).missing : null;
		if (missing === null || (this.#state.kind !== "asking" && this.#state.kind !== "recording")) return;
		this.#fail("setup", missing);
		await this.#hush();
		this.#waiting.length = 0;
		await this.#sending;
		void this.#forget();
	}

	/**
	 * Stops, and leaves the rest to the server: done once it has all of it and `order`, which it gets after `before` is
	 * done. `false`: it won't have it.
	 */
	async hand(order: Omit<Order, "pieces" | "seconds">, before: Promise<unknown>, told: (order: Order) => void) {
		this.#set({ kind: "handed" });
		await this.#hush();
		if (this.#pieces === 0) return false;
		const whole = { ...order, pieces: this.#pieces, seconds: Math.round(this.seconds) };
		told(whole);
		// All at once: whatever is on its way arrives, also where the page is closed now.
		const rest = Promise.all(this.#waiting.map((piece) => this.#put(piece, true)));
		const taken = await before.then(() => tell(this.id, whole));
		await rest;
		if (!taken) return false;
		await this.#send();
		this.#set({ kind: "over" });
		return true;
	}

	/** Stops and has it written down. */
	async finish(sends = false): Promise<string | undefined> {
		await this.#hush();
		this.#set({ kind: "writing", sends });
		await this.#send();
		// Not taken: it is kept here for another try.
		if (this.#state.kind === "writing" && this.#waiting.length > 0) this.#fail("broken");
		for (;;) {
			if (this.#state.kind !== "writing") return undefined;
			const answer = await ask(`/${this.id}`, { method: "POST" });
			if (this.#state.kind !== "writing") return undefined;
			if (refused(answer)) {
				this.#fail("broken");
				return undefined;
			}
			if (answer?.ok !== true) {
				await pause(1500);
				continue;
			}
			const written = (await answer.json()) as Written;
			if (written.kind === "written") return written.text;
			if (written.kind === "failed") {
				this.#fail(written.why, written.why === "setup" ? written.missing : undefined);
				return undefined;
			}
		}
	}

	/** Stops, and nobody wants it: all of it is still there until `drop`. */
	async discard(): Promise<void> {
		this.#set({ kind: "discarded" });
		await this.#hush();
		await this.#send();
	}

	/** It waits for a word on it, as if the person came back to it. */
	keep(why?: Why, missing?: string): void {
		this.#set({
			kind: "left",
			seconds: this.seconds,
			...(why === undefined ? {} : { why }),
			...(missing === undefined ? {} : { missing }),
		});
	}

	/** Its words are where they belong, or nobody wants them. */
	drop(): void {
		if (this.#state.kind === "over") return;
		void this.#hush();
		this.#waiting.length = 0;
		this.#set({ kind: "over" });
		void this.#sending?.catch(() => {}).then(() => this.#forget());
		if (this.#sending === undefined) void this.#forget();
	}

	/** Nobody sees it any more: no microphone stays on behind a person's back. What was said is found again later. */
	async leave(): Promise<void> {
		// What went wrong is no news any more.
		if (this.#state.kind === "failed") return this.#state.kept ? this.keep() : this.drop();
		if (this.#state.kind !== "recording" && this.#state.kind !== "asking") return;
		await this.#hush();
		// One that never heard anything has nothing to say.
		if (this.#part < 0) return this.drop();
		this.keep();
		await this.#send();
	}

	#fail(why: Trouble, missing?: string): void {
		// Told before it began, or found nowhere: there is nothing to try again with.
		const kept = this.#state.kind === "writing" && why !== "gone";
		// Tried again it does what it was meant to.
		const sends = this.#state.kind === "writing" && this.#state.sends;
		this.#set({ kind: "failed", why, kept, sends, ...(missing === undefined ? {} : { missing }) });
	}

	async #forget(): Promise<void> {
		for (let tries = 0; tries < 5; tries++) {
			const answer = await ask(`/${this.id}`, { method: "DELETE" });
			if (answer?.ok) return;
			await pause(2000);
		}
	}

	async #listen(): Promise<void> {
		if (this.#asks) return;
		this.#asks = true;
		await this.#open().finally(() => {
			this.#asks = false;
		});
	}

	async #open(): Promise<void> {
		session("play-and-record");
		let stream: MediaStream;
		try {
			stream = await navigator.mediaDevices.getUserMedia({
				audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
			});
		} catch (error) {
			const blocked = (error as DOMException).name === "NotAllowedError";
			if (this.#state.kind !== "asking" && this.#state.kind !== "recording") return;
			// Heard something already: that is kept, a press finishes it, and it goes on once the microphone is free.
			// Not where a person said no: asked again, they would be asked again.
			if (this.#part >= 0) {
				if (!blocked) setTimeout(this.#looked, AGAIN_MS);
				return this.#set({ kind: "recording", quiet: true });
			}
			this.#end();
			return this.#fail(blocked ? "blocked" : "noMicrophone");
		}
		if (this.#state.kind !== "asking" && this.#state.kind !== "recording") {
			for (const track of stream.getTracks()) track.stop();
			return;
		}
		this.#stream = stream;
		const [track] = stream.getAudioTracks();
		if (track !== undefined) {
			track.onmute = () => this.#heard(false);
			track.onunmute = () => this.#heard(true);
			track.onended = this.#taken;
		}
		this.#record(stream);
		this.#watch(stream);
		this.#heard(track?.muted !== true);
		void this.#stayAwake();
	}

	#record(stream: MediaStream): void {
		const part = ++this.#part;
		let n = 0;
		const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
		const recorder = new MediaRecorder(stream, {
			audioBitsPerSecond: BITS,
			...(mimeType === undefined ? {} : { mimeType }),
		});
		recorder.ondataavailable = ({ data }) => {
			if (data.size === 0 || this.#state.kind === "over") return;
			this.#pieces++;
			this.#waiting.push({ part, n: n++, sound: data });
			void this.#send();
		};
		recorder.onerror = this.#taken;
		this.#recorder = recorder;
		recorder.start(PIECE_MS);
	}

	/** For the picture of it alone: a phone may stop this while it is locked, the recorder goes on. */
	#watch(stream: MediaStream): void {
		void this.#sound?.close().catch(() => {});
		this.#sound = new AudioContext();
		this.#ear = this.#sound.createAnalyser();
		this.#ear.fftSize = this.#samples.length;
		this.#sound.createMediaStreamSource(stream).connect(this.#ear);
		void this.#sound.resume().catch(() => {});
	}

	#heard(is: boolean): void {
		if (this.#state.kind !== "asking" && this.#state.kind !== "recording") return;
		if (is) this.#since ??= Date.now();
		else this.#stopClock();
		this.#set({ kind: "recording", quiet: !is });
	}

	#stopClock(): void {
		if (this.#since !== undefined) this.#before += Date.now() - this.#since;
		this.#since = undefined;
	}

	/** The phone took the microphone away. */
	readonly #taken = () => {
		if (this.#state.kind !== "recording") return;
		void this.#silence();
		this.#heard(false);
		if (document.visibilityState === "visible") void this.#listen();
	};

	/** The page is looked at again. */
	readonly #looked = () => {
		if (document.visibilityState !== "visible" || this.#state.kind !== "recording") return;
		void this.#sound?.resume().catch(() => {});
		void this.#stayAwake();
		void this.#send();
		const live = this.#stream?.getAudioTracks()[0]?.readyState === "live" && this.#recorder?.state === "recording";
		if (!live) this.#taken();
	};

	/** The screen doesn't go dark by itself meanwhile; a person may still lock it. */
	async #stayAwake(): Promise<void> {
		if (this.#awake?.released === false) return;
		const awake = await navigator.wakeLock?.request("screen").catch(() => undefined);
		if (this.#state.kind === "recording") this.#awake = awake;
		else void awake?.release().catch(() => {});
	}

	/** Ends the browser's recorder, its last piece on its way. */
	async #silence(): Promise<void> {
		const recorder = this.#recorder;
		const stream = this.#stream;
		this.#recorder = undefined;
		this.#stream = undefined;
		if (recorder !== undefined && recorder.state !== "inactive")
			await new Promise<void>((done) => {
				recorder.onstop = () => done();
				recorder.stop();
				// A phone that took the microphone may never say so.
				setTimeout(done, 1500);
			});
		for (const track of stream?.getTracks() ?? []) {
			track.onended = null;
			track.stop();
		}
	}

	async #hush(): Promise<void> {
		this.#stopClock();
		this.#end();
		await this.#silence();
	}

	#end(): void {
		document.removeEventListener("visibilitychange", this.#looked);
		void this.#awake?.release().catch(() => {});
		void this.#sound?.close().catch(() => {});
		this.#sound = undefined;
		this.#ear = undefined;
		session("auto");
	}

	/** Sends what waits, one after another, until it is there. */
	#send(): Promise<void> {
		this.#sending ??= (async () => {
			for (let piece = this.#waiting[0]; piece !== undefined; piece = this.#waiting[0]) {
				const answer = await this.#put(piece, false);
				if (refused(answer)) return;
				if (answer?.ok !== true) await pause(1000);
			}
		})().finally(() => {
			this.#sending = undefined;
		});
		return this.#sending;
	}

	/** `lasts`: also where the page is closed meanwhile. */
	async #put(piece: Piece, lasts: boolean): Promise<Response | undefined> {
		const { part, n, sound } = piece;
		const path = `/${this.id}/${part}/${n}?place=${encodeURIComponent(this.place)}`;
		const answer = await ask(path, { method: "PUT", body: sound, keepalive: lasts && sound.size < LASTS });
		const at = answer?.ok ? this.#waiting.indexOf(piece) : -1;
		if (at >= 0) this.#waiting.splice(at, 1);
		return answer;
	}

	#set(state: State): void {
		if (this.#state.kind === "over") return;
		this.#state = state;
		for (const listener of this.#listeners) listener();
	}
}

/** `play-and-record` keeps an iPhone's microphone on as the page goes to the back; `auto` gives its sound back. */
function session(type: string): void {
	const { audioSession } = navigator as { audioSession?: AudioSession };
	if (audioSession === undefined) return;
	try {
		audioSession.type = type;
	} catch {
		// An older phone knows no such type: it does as it does.
	}
}
