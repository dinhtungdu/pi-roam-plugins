// Voice mode's engine for the page's one voice conversation (`talking.ts`), run by the keeper (`keeper.tsx`) whatever is
// shown, and the conversation as the engine uses it. It goes on until it is ended; closing the page ends it. After Mario
// Zechner's voice mode (voice-button.tsx).
import { type Context, reportError, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type Action, type Held, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useReducer, useRef } from "react";
import { signedIn } from "../recorder.ts";
import { type VoiceChat, VoiceEngine } from "./engine.ts";
import {
	LOG_PATH,
	PausePreference,
	type Setup,
	SpeedPreference,
	VoiceMode,
	VoicePreference,
	VoiceService,
	voiceId,
} from "./names.ts";
import { lendMicrophone, takeMicrophone } from "./one-microphone.ts";
import type { LogBatch } from "./protocol.ts";
import { forgetTalk, isTalk } from "./talking.ts";

const SETUP = ["setup"] as const;
const NOTHING = [] as const;

export type Voice = {
	readonly engine: VoiceEngine;
	readonly setup: Setup;
	readonly on: boolean;
	/** It begins by itself once it is set up. */
	readonly waits: boolean;
	readonly end: () => void;
	readonly accept: () => void;
};

/** None where nobody can talk: outside a conversation, for who may not write there, without a microphone. */
export function useVoice(session: SessionId | undefined, conversation: ConversationKey | undefined): Voice | undefined {
	const [, changed] = useReducer((count: number) => count + 1, 0);
	const at = useMemo(
		() => (session === undefined || conversation === undefined ? undefined : { session, conversation }),
		[session, conversation],
	);
	const key = `${session}/${conversation}`;
	const service = useHeld(VoiceService, at && {}, SETUP);
	const talk = useHeld(AgentConversation, at, NOTHING);
	const held = service.kind === "ready" ? service.held : undefined;
	const chat = talk.kind === "ready" ? talk.held : undefined;
	const { overlap: ask } = useAction(held);
	const { overlap: run } = useAction(chat);
	const [voice] = usePreference(VoicePreference);
	const [speed] = usePreference(SpeedPreference);
	const [pause] = usePreference(PausePreference);
	const setup = held?.data.setup;
	const ready = setup?.state === "ready";

	// What the engine reads when it acts: the latest of each.
	const now = useRef({ held, chat, ask, run, voice, speed });
	useLayoutEffect(() => {
		now.current = { held, chat, ask, run, voice, speed };
	});
	const engine = useMemo(
		() =>
			new VoiceEngine(
				{
					address: async () => {
						const { held, ask } = now.current;
						if (held === undefined || at === undefined) throw new Error("Pi isn't reachable yet");
						return (await answerOf(ask, (ctx) => held.plain.roomUrl(at, ctx))).url;
					},
				},
				() => chatOf(now.current.chat, now.current.run),
				() => ({ voice: voiceId(now.current.voice), speed: now.current.speed }),
				changed,
				sendLog,
			),
		[at],
	);
	const on = engine.running;
	const mode = useHeld(VoiceMode, on ? at : undefined, NOTHING);
	const set = mode.kind === "ready" ? mode.held.can.send : undefined;
	const { overlap: setting } = useAction(set);
	useEffect(() => {
		if (set === undefined || !on) return;
		const said = (is: boolean) =>
			void setting((ctx) => set.set({ on: is }, ctx)).then((done) => {
				if (is && done.kind === "failed") reportError("dictation: voice mode's switch", done.error);
			});
		said(true);
		return () => said(false);
	}, [set, on, setting]);

	const start = useEffectEvent(() => {
		if (engine.running) return;
		takeMicrophone();
		void engine.start();
	});
	const end = () => {
		engine.stop();
		// What went wrong is no news any more.
		engine.error = undefined;
		forgetTalk(key);
		changed();
	};
	useEffect(() => () => engine.stop(), [engine]);
	// Back where it was on, or ready after a wait. A turn later: a mount that is taken back at once starts none.
	useEffect(() => {
		if (!ready) return;
		const look = () => {
			if (!document.hidden && isTalk(key) && engine.phase !== "error") start();
		};
		const soon = setTimeout(look);
		document.addEventListener("visibilitychange", look);
		return () => {
			clearTimeout(soon);
			document.removeEventListener("visibilitychange", look);
		};
	}, [engine, key, ready]);
	const letGo = useEffectEvent(end);
	useEffect(() => (on ? lendMicrophone(() => letGo()) : undefined), [on]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the engine reads the new one through `now`.
	useEffect(() => engine.rebind(), [engine, chat]);
	useEffect(() => engine.setPause(pause), [engine, pause]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the engine reads both through `now`.
	useEffect(() => engine.voiceChanged(), [engine, voice, speed]);
	// An iPhone lets sound begin only as a finger is lifted or put down, not while it holds: the end of the hold is one.
	const stuck = engine.audioBlocked;
	useEffect(() => {
		if (!on) return;
		const touched = () => engine.running && (stuck || engine.phase === "connecting") && engine.unblock();
		const presses = ["pointerup", "touchend"] as const;
		for (const press of presses) addEventListener(press, touched, { capture: true });
		return () => {
			for (const press of presses) removeEventListener(press, touched, { capture: true });
		};
	}, [engine, on, stuck]);

	if (setup === undefined || held === undefined || chat?.can.send === undefined) return undefined;
	if (navigator.mediaDevices === undefined) return undefined;
	return {
		engine,
		setup,
		on,
		waits: isTalk(key) && !on,
		end,
		accept: () => void ask((ctx) => held.plain.setUp(ctx)),
	};
}

function chatOf(chat: Held<typeof AgentConversation> | undefined, run: Action["overlap"]): VoiceChat | undefined {
	const view = chat?.can.read?.view;
	const send = chat?.can.send?.submit;
	const stop = chat?.can.stop?.abort;
	if (view === undefined || send === undefined) return undefined;
	return {
		// Pi sends its view without a schema.
		view: view as VoiceChat["view"],
		chatMode: false,
		agentName: "Pi",
		run,
		send: (text, requestId) => answerOf(run, (ctx) => send({ parts: [text], whenBusy: "steer", requestId }, ctx)),
		stop: async () => {
			if (stop !== undefined) await answerOf(run, (ctx) => stop(ctx));
			return { restored: [] };
		},
	};
}

/** What `call` answers; refused, it fails with the refusal's words. */
async function answerOf<T>(run: Action["overlap"], call: (ctx: Context) => Promise<T>): Promise<T> {
	const done = await run(call);
	if (done.kind === "failed") throw new Error(done.error);
	return done.value;
}

async function sendLog(batch: LogBatch): Promise<void> {
	const answer = await fetch(LOG_PATH, {
		method: "POST",
		headers: { ...signedIn(), "content-type": "application/json" },
		body: JSON.stringify(batch),
		keepalive: true,
	});
	// A refusal is final; what the server couldn't take is sent again.
	if (answer.status >= 500) throw new Error(`HTTP ${answer.status}`);
}

/** Its set-up, where somebody could talk in this conversation: as `useVoice` says, without an engine. */
export function useVoiceSetup(
	session: SessionId | undefined,
	conversation: ConversationKey | undefined,
): Setup | undefined {
	const at = useMemo(
		() => (session === undefined || conversation === undefined ? undefined : { session, conversation }),
		[session, conversation],
	);
	const service = useHeld(VoiceService, at && {}, SETUP);
	const talk = useHeld(AgentConversation, at, NOTHING);
	const setup = service.kind === "ready" ? service.held.data.setup : undefined;
	const sends = talk.kind === "ready" && talk.held.can.send !== undefined;
	if (setup === undefined || !sends || navigator.mediaDevices === undefined) return undefined;
	return setup;
}
