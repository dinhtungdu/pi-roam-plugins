// The microphone beside Send, and what stands in its place while there is more to say: the recording's own row (`bar.tsx`)
// over all of the message box's, or, small enough to leave Send alone, what waits from before and the way back to what
// was just discarded. What is sent is the server's from then on (`sending.ts`), and stands over the field (`sent.tsx`).

import { Button, IconButton } from "@earendil-works/elanor-react";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { CloseIcon, useHeld, useHost, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bar } from "./bar.tsx";
import type { BeginProps } from "./begin.ts";
import styles from "./dictate.module.css";
import { type Around, useField } from "./field.ts";
import { MicIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { NEVER, Recording, SAID_MS, takeBack, UNDO_MS, undo, WORTH_S } from "./recorder.ts";
import { Outgoing } from "./route.ts";
import { leaving, resend, send as sendIt } from "./sending.ts";
import { Sent } from "./sent.tsx";
import { useHold } from "./voice/hold.ts";
import { ElsewhereLine, VoiceLine } from "./voice/line.tsx";
import { SetupSheet } from "./voice/setup.tsx";
import { endTalk, keyOf, startTalk, useBox, useTalk, useTalkVoice } from "./voice/talking.ts";
import { useVoiceSetup } from "./voice/use-voice.ts";
import { WaveButton, WaveIcon } from "./voice/wave-button.tsx";
import { clock } from "./wave.tsx";

type Box = {
	/** Listens, with `quote` in the message. */
	readonly begin: (quote: string) => void;
	/** Puts the words into the message, and sends that. */
	readonly add: (text: string, sends: boolean) => void;
	/** Has back what the server didn't take. */
	readonly back: (recording: Recording, around: Around) => void;
};

/** The recordings of this page, by where they are for: they outlive the button, which a page may draw anew. */
const kept = new Map<string, Recording>();
/** The message boxes on the page: words that come once a person went elsewhere have none to go to. */
const boxes = new Map<string, Box>();
/** What waits there behind another that came after it. */
const behind = new Map<string, Recording[]>();
/** Those that came back and were seen to on this page. */
const seen = new Set<string>();
/** How many buttons on the page show a recording. */
const holders = new WeakMap<Recording, number>();
/** A button drawn anew takes it over within this. */
const HANDED_MS = 1500;
/** A tap on Send may be two. */
const SPENT_MS = 700;

const placeOf = ({ workspace, session, conversation }: Partial<ComposerButtonProps["where"]>) =>
	[session ?? workspace, conversation ?? ""].join("/");
const forget = (recording: Recording) => {
	if (kept.get(recording.place) === recording) kept.delete(recording.place);
};
const ITEMS = ["items"] as const;
const ARCHIVED = ["archived"] as const;
/** What voice mode shows before it is set up. */
const SETUP = "tung.dictation.voice";

/** `BeginDictation`, as Dictation draws it: where a message box has the microphone, and the browser can record. */
export function Begin({ children, ...where }: BeginProps): ReactNode {
	const place = placeOf(where);
	if (!boxes.has(place) || navigator.mediaDevices === undefined || !("MediaRecorder" in window)) return null;
	return children((quote) => boxes.get(place)?.begin(quote));
}

export function Dictate({ where, focus }: ComposerButtonProps) {
	const place = placeOf(where);
	const { session, conversation } = where;
	const host = useHost();
	const field = useField();
	const root = useRef<HTMLSpanElement>(null);
	// Voice mode runs in the page's keeper (`voice/keeper.tsx`), here only while it was begun here.
	const key = keyOf(session, conversation);
	useBox(key);
	const setup = useVoiceSetup(session, conversation);
	const talking = useTalk();
	const voice = useTalkVoice(key);
	const [elsewhere, setElsewhere] = useState(false);
	useEffect(() => {
		if (!elsewhere) return;
		const timer = setTimeout(() => setElsewhere(false), SAID_MS);
		return () => clearTimeout(timer);
	}, [elsewhere]);
	const sheet = useSheet();
	const [recording, setRecording] = useState(() => kept.get(place));
	const [nothing, setNothing] = useState(false);
	const [spent, setSpent] = useState(false);
	const { t } = useMessages(messages);
	const state = useSyncExternalStore(recording?.subscribe ?? NEVER.subscribe, recording?.read ?? NEVER.read);
	const free = state.kind === "over";

	const known = useHeld(Outgoing, {}, ITEMS);
	const there = known.kind === "ready" ? known.held.data.items : undefined;
	const here = useSyncExternalStore(leaving.subscribe, leaving.read);
	const mine = useMemo(() => (there ?? []).filter((item) => item.place === place), [there, place]);
	const only = useMemo(
		() => new Set(here.filter(({ id }) => !mine.some((item) => item.id === id)).map(({ id }) => id)),
		[here, mine],
	);
	const going = [
		...mine.filter(({ why }) => why === undefined),
		...here.filter((item) => item.place === place && only.has(item.id)),
	];
	// One this page still has a part of isn't back: it goes on once that is there.
	const back = mine.find(({ id, why }) => why !== undefined && !seen.has(id) && !here.some((each) => each.id === id));
	const bring = useEffectEvent(async () => {
		if (back === undefined) return;
		seen.add(back.id);
		take(Recording.back(back));
		const around = await takeBack(back.id);
		if (around !== null) field.put(around);
	});
	const returned = free ? back?.id : undefined;
	useEffect(() => {
		if (returned !== undefined) void bring();
	}, [returned]);
	const next = useEffectEvent(() => {
		const before = behind.get(place)?.pop();
		if (before !== undefined) take(before);
	});
	useEffect(() => {
		if (free && returned === undefined) next();
	}, [free, returned]);
	const again = useEffectEvent(() => resend(host, place, field.put));
	useEffect(() => void again(), []);
	useEffect(() => {
		if (!spent) return;
		const timer = setTimeout(() => setSpent(false), SPENT_MS);
		return () => clearTimeout(timer);
	}, [spent]);
	// Pi's own Send brings an archived subagent back first.
	const choice = useHeld(
		ConversationChoice,
		session === undefined || conversation === undefined ? undefined : { session, conversation },
		ARCHIVED,
	);
	const archived = choice.kind === "ready" && choice.held.data.archived;

	const found = useEffectEvent((left: Recording) => {
		if (recording === undefined || recording.read().kind === "over") take(left);
	});
	useEffect(() => {
		let gone = false;
		void Recording.leftAt(place).then((left) => !gone && left !== undefined && found(left));
		return () => {
			gone = true;
		};
	}, [place]);
	const put = useEffectEvent((text: string, sends: boolean) => {
		if (text === "") setNothing(true);
		else {
			field.add(text);
			show();
		}
		if (sends) field.send();
		write();
	});
	const refused = useEffectEvent((recording: Recording, around: Around) => {
		take(recording);
		field.put(around);
	});
	const begin = useEffectEvent((quote: string) => {
		const on = recording !== undefined && ["asking", "recording", "writing"].includes(state.kind);
		const to = on ? recording : start();
		to.quotes = [...to.quotes, field.quote(quote)];
		show();
	});
	useEffect(() => {
		const box: Box = {
			begin: (quote) => begin(quote),
			add: (text, sends) => put(text, sends),
			back: (recording, around) => refused(recording, around),
		};
		boxes.set(place, box);
		return () => {
			if (boxes.get(place) === box) boxes.delete(place);
		};
	}, [place]);
	// Gone from the page for good, the microphone goes off; what was said is found again by the next one here.
	useEffect(() => {
		if (recording === undefined) return;
		holders.set(recording, (holders.get(recording) ?? 0) + 1);
		return () => {
			const left = (holders.get(recording) ?? 1) - 1;
			holders.set(recording, left);
			setTimeout(() => {
				if (holders.get(recording) !== 0) return;
				void recording.leave();
				if (recording.read().kind === "over") forget(recording);
			}, HANDED_MS);
		};
	}, [recording]);
	useEffect(() => {
		if (!nothing) return;
		const timer = setTimeout(() => setNothing(false), SAID_MS);
		return () => clearTimeout(timer);
	}, [nothing]);

	const take = (next: Recording) => {
		const now = kept.get(place);
		if (now !== undefined && now !== next && now.read().kind === "left")
			behind.set(place, [...(behind.get(place) ?? []), now]);
		kept.set(place, next);
		setRecording(next);
	};
	/** What came last, where a long message scrolls: only a cursor in it would do that by itself. */
	const show = () => {
		const written = root.current?.closest("[data-composer]")?.querySelector("[data-message]");
		requestAnimationFrame(() => written?.scrollIntoView({ block: "end" }));
	};
	/** Back to the text; on a phone that would raise the keyboard, over what was just written. */
	const write = () => {
		if (!matchMedia("(pointer: coarse)").matches) focus();
	};
	const start = () => {
		// One microphone: what it hears would go to the voice conversation.
		endTalk();
		const next = new Recording(place);
		const before = recording?.read();
		// Tried again it is for the same quote.
		if (recording !== undefined && before?.kind === "failed") next.quotes = recording.quotes;
		// What was discarded here, or went wrong, is over with the next; what waits, waits on.
		if (before?.kind === "failed" && before.kept) recording?.keep();
		else if (before?.kind !== "left") recording?.drop();
		setNothing(false);
		take(next);
		void next.start();
		return next;
	};
	const discard = () => {
		if (recording === undefined) return;
		// The last one first: two of the same words differ only in what stands around them.
		recording.quotes = recording.quotes.toReversed().filter(field.unquote).toReversed();
		if (recording.seconds < WORTH_S && recording.quotes.length === 0) recording.drop();
		else {
			void recording.discard();
			setTimeout(() => {
				// Taken back meanwhile, it stays; discarded once more, it goes a little sooner.
				if (recording.read().kind === "discarded") recording.drop();
				if (recording.read().kind === "over") forget(recording);
			}, UNDO_MS);
		}
		write();
	};
	const regret = () => {
		if (recording === undefined) return;
		recording.quotes = recording.quotes.map(field.quote);
		if (recording.seconds < WORTH_S) recording.drop();
		else recording.keep();
	};
	const use = async (sends = false) => {
		if (recording === undefined) return;
		const text = await recording.finish(sends);
		if (text === undefined) return;
		const box = boxes.get(place);
		// Written down for a message box that isn't there any more: it waits for the person to come back.
		if (box === undefined) return recording.keep();
		if (sends && text === "") return recording.keep("heard");
		box.add(text, sends);
		recording.drop();
		forget(recording);
	};
	const send = async () => {
		if (recording === undefined) return;
		// Where no session is yet, Pi's own Send makes it, with what is chosen and attached here: that is this page's to do.
		if (session === undefined || conversation === undefined || archived || field.holds()) return use(true);
		const chats = root.current?.closest("[data-composer]")?.querySelector('[data-composer-chat-mode="on"]');
		const around = field.take();
		forget(recording);
		setRecording(undefined);
		setSpent(true);
		write();
		const to = { session, conversation, whenBusy: "steer", to: chats ? "people" : "agent" } as const;
		if (await sendIt(host, recording, to, around)) return;
		recording.keep(recording.seconds < WORTH_S ? "heard" : "unsent");
		const box = boxes.get(place);
		if (box === undefined) kept.set(place, recording);
		else box.back(recording, around);
	};
	const talk =
		setup === undefined || session === undefined || conversation === undefined
			? undefined
			: () => {
					if (talking !== undefined && talking.key !== key) return setElsewhere(true);
					startTalk(session, conversation);
					if (setup.state !== "ready") sheet.open(SETUP);
				};
	// Set up with the sheet open: there is nothing more for it to say.
	const talks = voice?.on === true && sheet.isOpen(SETUP);
	useEffect(() => {
		if (talks) sheet.close();
	}, [talks, sheet.close]);
	const shell = (inside: ReactNode) => (
		<>
			{inside}
			<span hidden ref={root} />
			{voice === undefined ? null : <VoiceLine near={root} voice={voice} />}
			{elsewhere && talking !== undefined && talking.key !== key ? (
				<ElsewhereLine near={root} session={talking.session} />
			) : null}
			{voice !== undefined && sheet.isOpen(SETUP) ? (
				<SetupSheet
					close={() => {
						// Not accepted: it doesn't begin by itself one day.
						if (voice.setup.state === "unasked") endTalk();
						sheet.close();
					}}
					voice={voice}
				/>
			) : null}
			<Sent back={state.kind === "left" ? state : undefined} here={only} items={going} near={root} undo={undo} />
		</>
	);

	// Voice mode leaves the message box as it is, to write in meanwhile.
	if (voice?.on) return shell(<WaveButton voice={voice} />);
	if (recording !== undefined && state.kind === "left")
		return shell(<Left discard={discard} seconds={state.seconds} use={() => void use()} />);
	if (recording !== undefined && state.kind !== "over" && state.kind !== "discarded" && state.kind !== "handed")
		return shell(
			<Bar
				close={() => void recording.leave()}
				discard={discard}
				recording={recording}
				send={() => void send()}
				start={start}
				use={() => use(state.kind === "failed" && state.sends)}
			/>,
		);
	return shell(
		<>
			{state.kind === "discarded" ? <Dropped undo={regret} /> : nothing ? <Nothing /> : null}
			<Microphone hold={talk} label={t(talk === undefined ? "dictate" : "dictateOrTalk")} start={start} />
			{spent ? <span className={styles.spent} data-studio-rests="" /> : null}
		</>,
	);
}

/** What was said before and waits for a word on it. */
export function Left({
	seconds,
	use,
	discard,
}: {
	readonly seconds: number;
	readonly use: () => void;
	readonly discard: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<span className={styles.left} data-studio-rests="" data-tung-dictating="left">
			<Button className={styles.add} data-tung-dictation="use" density="compact" hierarchy="secondary" onClick={use}>
				<span className={styles.offer}>
					<span className={styles.before}>{t("left")}</span>
					<time>{clock(seconds)}</time>
					{t("add")}
				</span>
			</Button>
			<IconButton
				aria-label={t("discard")}
				data-tung-dictation="discard"
				density="default"
				hierarchy="tertiary"
				onClick={discard}
				title={t("discard")}
			>
				<CloseIcon />
			</IconButton>
		</span>
	);
}

/** The way back to what was just discarded. */
export function Dropped({ undo }: { readonly undo: () => void }) {
	const { t } = useMessages(messages);
	return (
		<span className={styles.said} data-studio-rests="">
			<output className={styles.before}>{t("discarded")}</output>
			<Button data-tung-dictation="undo" density="compact" hierarchy="tertiary" onClick={undo}>
				{t("undo")}
			</Button>
		</span>
	);
}

export function Nothing() {
	const { t } = useMessages(messages);
	return (
		<output className={styles.said} data-studio-rests="">
			{t("nothing")}
		</output>
	);
}

export function Microphone({
	label,
	start,
	hold,
}: {
	readonly label: string;
	readonly start: () => void;
	/** What it does held down, where it does something else then. */
	readonly hold?: (() => void) | undefined;
}) {
	const { pressed, ...presses } = useHold(start, hold);
	return (
		<IconButton
			aria-label={label}
			className={styles.mic}
			data-studio-rests=""
			data-tung-dictate=""
			density="default"
			hierarchy="tertiary"
			title={label}
			{...presses}
		>
			{pressed ? <WaveIcon /> : <MicIcon />}
		</IconButton>
	);
}
