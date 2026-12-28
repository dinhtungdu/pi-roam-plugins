// A person's voice room on the server: `WS <ROOM_PATH>/<session>/<conversation>`, by an address good for one connection
// (`VoiceService.roomUrl`), bridged to the speech server's `/room` (`protocol.ts`). The page talks only to Pi, which signs
// in there with the token of this start and says who is talking, from the request's person and never from the page. A
// person has a room for each conversation, their tabs and devices in it together, so a sentence is said once. It closes
// as soon as they may no longer send to the agent. From Mario Zechner's voice mode (bridge.ts).

import { createHash } from "node:crypto";
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	checkValue,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	SessionId,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { callerKey, Http, type HttpRequest, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import type { Hearing } from "../hearing.ts";
import { dictationPlugin } from "../plugin.ts";
import { ROOM_PATH } from "./names.ts";
import { MAX_SPEAK_TEXT } from "./protocol.ts";
import { speechAt } from "./server.ts";

/** A browser's text commands the room takes (anything else is dropped): the voice protocol's. */
const COMMANDS = new Set(["reset", "vad", "config", "speak", "cancel"]);

/** The largest frame the page sends: 16 kHz PCM16 microphone frames are a few KB; a second of preroll 16 KB. */
const MAX_PAYLOAD = 64 * 1024;

/** Sockets one person may hold at once (tabs, devices and reconnects; more is abuse of the speech service). */
const MAX_SOCKETS = 6;

/** The close code the page reads as "no speech service yet" (`engine.ts`, `UNSET_CODE`): it asks again later. */
const UNSET_CODE = 1013;

/** What is used of the `ws` socket Pi hands over. */
type PageSocket = {
	readonly readyState: number;
	readonly OPEN: number;
	close(code?: number, reason?: string): void;
	send(data: string | Uint8Array, how?: { readonly binary: boolean }): void;
	on(event: "close", listener: () => void): void;
	on(event: "message", listener: (data: Buffer, binary: boolean) => void): void;
};

/** Open sockets per person. */
const open = new Map<string, number>();

/** Serves the voice room's socket on `host`. */
export function serveBridge(host: FacetHost<PiRoamPrincipal>, hearing: Hearing): void {
	contribute(host, dictationPlugin.id("voice-bridge"), (self) => {
		self.contribute(Http, {
			sockets: {
				[`${ROOM_PATH}/:session/:conversation`]: {
					handler: (socket, request, ctx) => {
						// By the time somebody has spoken, what writes it down is in memory.
						void hearing.warm(BACKGROUND_CONTEXT).catch(() => {});
						return bridge(socket, request, ctx);
					},
				},
			},
			maxPayload: MAX_PAYLOAD,
		});
	});
}

/** The service's room of `person` in `session`'s conversation `conversation` (its pattern: `^p2-[A-Za-z0-9_-]{3,160}$`). */
export function roomOf(session: string, conversation: string, person: string): string {
	const hash = createHash("sha256").update(`${session}/${conversation}/${person}`).digest("hex").slice(0, 40);
	return `p2-roam-${hash}`;
}

/** Bridges the page's `socket` to the person's room, while they may send to the session's agent. */
async function bridge(socket: PageSocket, request: HttpRequest, ctx: Ctx): Promise<void> {
	const { session, conversation } = request.params;
	const principal = ctx.principal as PiRoamPrincipal | undefined;
	if (
		checkValue(SessionId, session) !== undefined ||
		checkValue(ConversationKey, conversation) !== undefined ||
		principal?.kind !== "person"
	) {
		socket.close(1008, "Not a conversation");
		return;
	}
	const person = principal.person;
	const count = open.get(person) ?? 0;
	if (count >= MAX_SOCKETS) {
		socket.close(1008, "Too many voice connections");
		return;
	}
	open.set(person, count + 1);
	let counted = true;
	const uncount = () => {
		if (!counted) return;
		counted = false;
		const left = (open.get(person) ?? 1) - 1;
		if (left > 0) open.set(person, left);
		else open.delete(person);
	};
	socket.on("close", uncount);

	// Send on the session's agent thing, followed while the socket lives: taken back, the room ends at once.
	let access: Awaited<ReturnType<Awaited<ReturnType<typeof ctx.get<typeof SessionAccess>>>["answer"]["watch"]>>;
	try {
		const ref = await ctx.get(SessionAccess, { session: session as SessionId, callerKey: callerKey(principal) });
		access = await ref.answer.watch(ctx);
	} catch {
		socket.close(1008, "Not available");
		return;
	}
	const sends = (answer: { readonly ticks: readonly string[] } | null) => answer?.ticks.includes("send") ?? false;
	if (!sends(access.value)) {
		void access.stop();
		socket.close(1008, "You may not send to this session's agent");
		return;
	}
	const speech = speechAt();
	if (speech === undefined) {
		void access.stop();
		socket.close(UNSET_CODE, "Voice mode is still starting");
		return;
	}
	// Node's WebSocket (undici) takes headers beside the protocols.
	const upstream = new WebSocket(`${speech.url.replace(/^http/, "ws")}/room`, {
		headers: {
			Authorization: `Bearer ${speech.token}`,
			"X-Room": roomOf(session!, conversation!, person),
			"X-Participant-Id": person.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) || "person",
			"X-Participant-Name": "person",
			"X-Participant-Role": "owner",
		},
	} as unknown as string[]);
	upstream.binaryType = "arraybuffer";
	// Commands sent before the service answers wait for it (microphone frames are dropped: a few ms).
	const early: string[] = [];
	let closed = false;
	const close = (code = 1000, reason = "") => {
		if (closed) return;
		closed = true;
		void access.stop().catch(() => {});
		uncount();
		try {
			socket.close(code, reason);
		} catch {}
		try {
			upstream.close();
		} catch {}
	};
	access.start(async (call) => {
		if (call.kind === "value" && !sends(call.value)) close(1008, "Access ended");
	});
	upstream.addEventListener("open", () => {
		for (const command of early.splice(0)) upstream.send(command);
	});
	upstream.addEventListener("message", (event) => {
		if (socket.readyState !== socket.OPEN) return;
		if (typeof event.data === "string") socket.send(event.data);
		else socket.send(new Uint8Array(event.data as ArrayBuffer), { binary: true });
	});
	upstream.addEventListener("close", (event) =>
		close(1011, event.code === 1008 || event.code === 1013 ? event.reason.slice(0, 120) : "Speech service closed"),
	);
	upstream.addEventListener("error", () => close(1011, "Speech service unreachable or refused"));
	socket.on("message", (data, binary) => {
		if (binary) {
			// Microphone audio passes as it is (the service checks its size and rate).
			if (upstream.readyState === WebSocket.OPEN) upstream.send(new Uint8Array(data));
			return;
		}
		const text = data.toString();
		if (!isCommand(text)) return;
		if (upstream.readyState === WebSocket.OPEN) upstream.send(text);
		else if (upstream.readyState === WebSocket.CONNECTING && early.length < 64) early.push(text);
	});
	socket.on("close", () => close());
}

/** Whether `text` is a command the room takes from its owner (`COMMANDS`), a sentence no longer than the service's. */
export function isCommand(text: string): boolean {
	let command: { type?: unknown; text?: unknown };
	try {
		command = JSON.parse(text) as { type?: unknown; text?: unknown };
	} catch {
		return false;
	}
	if (typeof command !== "object" || command === null || typeof command.type !== "string") return false;
	if (!COMMANDS.has(command.type)) return false;
	return command.type !== "speak" || (typeof command.text === "string" && command.text.length <= MAX_SPEAK_TEXT);
}
