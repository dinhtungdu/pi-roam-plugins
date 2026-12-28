// Voice mode on the server: who accepted the voices' licence, the speech server that runs once somebody did, what a page
// knows of it, a voice to hear, and the page's log. After Mario Zechner's voice mode (store.ts, own-speech.ts, speech.ts,
// routes.ts), for one server on this machine.
import { join } from "node:path";
import { pluginFile } from "@earendil-works/chord/plugins";
import {
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	checkValue,
	constant,
	contribute,
	deny,
	type FacetHost,
	forbidden,
	method,
	num,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	type SessionId,
	str,
	until,
} from "@earendil-works/pi-roam/v1";
import {
	callerKey,
	Http,
	type HttpRequest,
	type HttpResponse,
	ServerRuntime,
	SessionAccess,
} from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import type { Hearing } from "../hearing.ts";
import { dictationPlugin } from "../plugin.ts";
import { serveBridge } from "./bridge.ts";
import {
	LOG_PATH,
	PausePreference,
	ROOM_PATH,
	SAMPLE_PATH,
	Setup,
	SpeedPreference,
	VOICES,
	VoicePreference,
	VoiceService,
	voiceId,
} from "./names.ts";
import { OFF, type OwnAddress, OwnProcess, type OwnProgress } from "./process.ts";
import { MAX_LOG_EVENTS, MAX_LOG_MESSAGE } from "./protocol.ts";
import { startWriter } from "./writer.ts";

/** The voices' licence, by the commit of the files it came with: another one would be asked for anew. */
const LICENCE = "supertonic-3@3cadd1ee6394adea1bd021217a0e650ede09a323";

/**
 * What counts as somebody speaking. A room isn't silent, and what is short or unsure there is mostly no word: the
 * server's own values, 0.5 and 0.15 s, took a keyboard and a cough for one.
 */
const HEARS = { VOICE_VAD_THRESHOLD: "0.7", VOICE_VAD_MIN_SPEECH: "0.25" };

const SAMPLE = "Hi. This is how I sound when I read my answers to you.";

const Accepted = obj({ licence: str(), by: str(), at: num() });
const Acceptances = dictationPlugin.table("voice-licence", {
	version: 1,
	columns: { licence: str(), by: str(), at: num() },
	key: ["licence"],
});
const VoiceStore = dictationPlugin.local("voice-store", {
	version: 1,
	params: {},
	members: {
		accepted: queries(Accepted, { all: obj({}) }),
		accept: method(obj({ by: str() })),
	},
});
/** The speech server, for as long as Pi runs. */
const VoiceServer = dictationPlugin.local("voice-server", {
	version: 1,
	params: {},
	members: { setup: Setup, tryAgain: method() },
});

let current: OwnProcess | undefined;
/** Where the speech server answers, once it can. */
export const speechAt = (): OwnAddress | undefined => current?.address;

export function setupOf(accepted: boolean, { phase, done, total, problem }: OwnProgress): Setup {
	const state = !accepted ? "unasked" : phase === "off" ? "starting" : phase;
	const percent = state === "downloading" && total > 0 ? Math.floor((done / total) * 100) : 0;
	return { state, percent, total, problem: state === "failed" ? problem : null };
}

export function serveVoice(host: FacetHost<PiRoamPrincipal>, hearing: Hearing): void {
	host.serve(VoiceStore, (_params, self) => {
		const rows = self.table(Acceptances);
		return {
			accepted: self.queries(
				rows,
				{ map: ({ licence, by, at }) => ({ licence, by, at }), reads: ["licence", "by", "at"] },
				{ all: (_args: Record<string, never>) => query(Acceptances) },
			),
			accept: ({ by }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(rows, { licence: LICENCE })) === undefined)
						tx.put(rows, { licence: LICENCE, by, at: Date.now() });
					return null;
				}, ctx),
		};
	});

	host.serve(VoiceServer, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		const accepted = self.liveQuery(self.get(VoiceStore, {}).accepted.all, {}, { first: 10 });
		const wanted = self.derive([accepted], ([{ rows }]) => rows.some(({ licence }) => licence === LICENCE));
		const progress = self.writable<OwnProgress>(OFF);
		const running = self.open(
			async () => {
				const writer = await startWriter((samples) => hearing.write(samples, BACKGROUND_CONTEXT));
				const cache = runtime.value.cacheDir;
				const own = new OwnProcess({
					file: pluginFile("bin/pi-speech"),
					folder: join(cache, "tung.dictation"),
					others: process.env.DICTATION_VOICE_MODELS ?? join(cache, "badlogic.voice", "models"),
					env: { ...HEARS, VOICE_WRITER: writer.url, VOICE_WRITER_TOKEN: writer.token },
					onProgress: (next) => {
						if (current === own) progress.set(next);
					},
					log: (line) => console.log(`[tung.dictation speech] ${line}`),
				});
				current = own;
				return { own, writer };
			},
			async ({ own, writer }) => {
				if (current === own) current = undefined;
				await own.close();
				await writer.close();
			},
		);
		self.onLive(async (ctx) => {
			for (;;) {
				const now = wanted.value;
				running.value.own.want(now);
				await until(wanted, (next) => next !== now, ctx);
			}
		});
		return {
			setup: self.derive([wanted, progress], ([yes, now]) => setupOf(yes, now)),
			tryAgain: async () => {
				running.value.own.retry();
				return null;
			},
		};
	});

	host.serve(
		VoiceService,
		(_params, principal, _admitted, self) => {
			const server = self.get(VoiceServer, {});
			const store = self.get(VoiceStore, {});
			const signIns = self.get(SignIns, {});
			return {
				setup: self.derive([server.setup], ([now]) => now),
				setUp: async (ctx) => {
					// Admitted: a person, never an agent.
					await store.accept({ by: (principal as Extract<PiRoamPrincipal, { kind: "person" }>).person }, ctx);
					return server.tryAgain(ctx);
				},
				roomUrl: async ({ session, conversation }, ctx) => {
					// The calling sign-in, not the object's principal: one object serves every sign-in of the person.
					const by = ctx.principal as PiRoamPrincipal | undefined;
					if (by?.kind !== "person" || by.signIn === undefined || !(await maySend(session, principal, ctx)))
						throw forbidden("dictation: they may not send to this session's agent");
					const path = `${ROOM_PATH}/${session}/${conversation}`;
					return (await signIns.urlToken({ signIn: by.signIn, path }, ctx)) as { url: string };
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({}) : deny("dictation: voice mode is a signed-in person's")),
		},
	);

	contribute(host, dictationPlugin.id("voice-parts"), (self) => {
		// Held from the start: it is there before anybody looks.
		self.get(VoiceServer, {});
		self.contribute(Preferences, [VoicePreference, SpeedPreference, PausePreference]);
		self.contribute(Http, {
			routes: { [`GET ${SAMPLE_PATH}`]: { handler: sample }, [`POST ${LOG_PATH}`]: { handler: log } },
		});
	});
	serveBridge(host, hearing);
}

/** Whether `principal` may send to the agent of `session` now. */
async function maySend(session: SessionId, principal: PiRoamPrincipal, ctx: Ctx): Promise<boolean> {
	const access = await ctx.get(SessionAccess, { session, callerKey: callerKey(principal) });
	const watched = await access.answer.watch(ctx);
	const answer = watched.value;
	await watched.stop();
	return answer?.ticks.includes("send") ?? false;
}

const isPerson = (ctx: Ctx) => (ctx.principal as PiRoamPrincipal | undefined)?.kind === "person";

async function sample({ query }: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	if (!isPerson(ctx)) return { kind: "error", status: 403 };
	const [voice = "", speed] = [query.get("voice") ?? "", Number(query.get("speed") ?? "1")];
	if (!VOICES.some((each) => each === voice) || checkValue(num({ min: 0.5, max: 2 }), speed) !== undefined)
		return { kind: "error", status: 400 };
	const at = speechAt();
	if (at === undefined) return { kind: "error", status: 503 };
	const reply = await fetch(`${at.url}/speak`, {
		method: "POST",
		headers: { authorization: `Bearer ${at.token}`, "content-type": "application/json" },
		body: JSON.stringify({ text: SAMPLE, voice: voiceId(voice), speed, language: "en" }),
		signal: AbortSignal.timeout(30_000),
	});
	if (!reply.ok) return { kind: "error", status: 502 };
	const bytes = new Uint8Array(await reply.arrayBuffer());
	return {
		kind: "bytes",
		mime: "audio/wav",
		size: bytes.byteLength,
		inline: true,
		read: async (offset, length) => bytes.slice(offset, offset + length),
	};
}

/** Each event is a line. It says how long a text was, never what. */
async function log(request: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	if (!isPerson(ctx)) return { kind: "error", status: 403 };
	const batch = (await request.json(MAX_LOG_EVENTS * (4 * MAX_LOG_MESSAGE + 64) + 1024)) as {
		client?: unknown;
		events?: { t?: unknown; message?: unknown }[];
	} | null;
	if (!Array.isArray(batch?.events) || batch.events.length > MAX_LOG_EVENTS) return { kind: "error", status: 400 };
	const client = String(batch.client).replace(/\W/g, "").slice(0, 16);
	for (const { t, message } of batch.events) {
		if (typeof t !== "number" || !Number.isFinite(t) || typeof message !== "string") continue;
		const said = message.slice(0, MAX_LOG_MESSAGE).replace(/\p{Cc}/gu, " ");
		console.log(`[tung.dictation voice ${client}] ${new Date(t).toISOString().slice(11, 23)} ${said}`);
	}
	return { kind: "json", value: null };
}
