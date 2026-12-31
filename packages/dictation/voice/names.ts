// Voice mode's names, for the page, the server and a session's worker.
import {
	bool,
	method,
	nul,
	num,
	obj,
	oneOf,
	Server,
	Session,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { dictationPlugin } from "../plugin.ts";

/**
 * What stands between a person and voice mode: nothing (`ready`), the voices' licence nobody has accepted yet
 * (`unasked`), or that its server starts, downloads its models (`percent` of `total` bytes) or failed (`problem`; it tries
 * again by itself).
 */
export const Setup = obj({
	state: oneOf("unasked", "starting", "downloading", "ready", "failed"),
	percent: num(),
	total: num(),
	problem: union([str(), nul()]),
});
export type Setup = Static<typeof Setup>;

/** Voice mode as people use it, on the server. */
export const VoiceService = dictationPlugin.remote("voice-service", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { setup: Setup },
	methods: {
		/** Accepts the voices' licence for this Pi, as the person who calls, and has the server start; again: tries again. */
		setUp: method(),
		/** An address of the caller's voice room of a conversation, good for one connection. */
		roomUrl: method(obj({ session: SessionId, conversation: ConversationKey }), obj({ url: str() })),
	},
});

/**
 * A person's voice mode in one conversation, on the session's worker: while anyone's is on, the agent is asked for short
 * answers to be read aloud. It lasts while the person's page holds it.
 */
export const VoiceMode = dictationPlugin.remote("voice-mode", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { on: bool() },
	methods: { set: method(obj({ on: bool() })) },
	ticks: { read: { gives: ["on"] }, send: { gives: ["on", "set"] } },
});

/** The voices of `speech/` (`VOICES` in crates/engine/src/lib.rs), the first one's own. */
export const VOICES = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"] as const;
export const voiceId = (voice: string) => `supertonic-${voice}`;
export const SPEEDS = [0.9, 1.05, 1.2, 1.35, 1.5] as const;
export const PAUSES = [0.8, 1, 1.2, 1.5, 2] as const;

export const VoicePreference = dictationPlugin.preference<string>("voice", {
	version: 1,
	schema: oneOf(...VOICES),
	default: "F1",
});
export const SpeedPreference = dictationPlugin.preference<number>("voice-speed", {
	version: 1,
	schema: num({ min: 0.5, max: 2 }),
	default: 1.05,
});
/** Seconds of silence after which what was said is sent. Shorter ones cut a thought into messages. */
export const PausePreference = dictationPlugin.preference<number>("voice-pause", {
	version: 1,
	schema: num({ min: 0.5, max: 2 }),
	default: 1,
});

/** `WS <ROOM_PATH>/<session>/<conversation>`: a person's voice room, by `roomUrl`. */
export const ROOM_PATH = dictationPlugin.route("voice-room");
/** `GET <SAMPLE_PATH>?voice&speed`: a voice, to hear it. */
export const SAMPLE_PATH = dictationPlugin.route("voice-sample");
/** `POST <LOG_PATH>` `{ client, events }`: what happened in the page, for the server's log: a phone's own is out of reach. */
export const LOG_PATH = dictationPlugin.route("voice-log");
