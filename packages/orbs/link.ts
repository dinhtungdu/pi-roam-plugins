// A pi-env connection's byte stream to an orb, over plain HTTP requests to its portal (`bridge.ts` is the other end).
// Portals drop what stays open several times an hour, so each side remembers how far it got and a cut request is asked
// again. A request also keeps an orb awake, and wakes a paused one. So with nothing going on the link asks nothing: the orb pauses
// by Amp's own rule, 20 minutes after the last request, and the next command wakes it with everything still there. The
// connection sees none of this, as the link answers its pings here. The same on the server and a worker.

import { randomUUID } from "node:crypto";
import type { Transport, TransportEvents } from "@earendil-works/pi-roam/v1/worker";

/** An orb's portal: where it is, and what signs a request in there (`fresh`: the last one was refused). */
export type Portal = {
	readonly url: string;
	readonly cookie: (fresh: boolean) => Promise<string>;
};

/** How long the link goes on after the last real traffic without a command running. */
const QUIET_MS = 5 * 60_000;
/** What a terminal says by itself counts as traffic this long after anything was last asked: a build to watch, not a server left on. */
const WATCHED_MS = 30 * 60_000;
/** How often it asks while a command runs, well within Amp's 20 minutes. */
const AWAKE_MS = 4 * 60_000;
/** How long an orb may take to answer: a paused one starts first. */
const PATIENCE_MS = 150_000;
/** How much the bridge may keep of what already came, before it is told. */
const KEPT = 4_000_000;
const PING_MS = 5000;
const PING = 6;
const PING_FRAME = Uint8Array.from([0, 0, 0, 11, PING, 0, 0, 0, 0, 0, 0, 0, 2, 123, 125]);

/** The portal can't be used: its orb is gone, or this Mac's Amp may not open it. */
export class PortalError extends Error {}

const wait = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((done) => {
		const timer = setTimeout(done, ms);
		signal?.addEventListener(
			"abort",
			() => {
				clearTimeout(timer);
				done();
			},
			{ once: true },
		);
	});

export type Ask = { readonly method?: string; readonly body?: Uint8Array | string; readonly signal?: AbortSignal };

/** Asks the bridge, again until it answers: while the orb wakes, after a cut, and once signed in anew. */
export async function askPortal(portal: Portal, path: string, ask: Ask = {}): Promise<Response> {
	const until = Date.now() + PATIENCE_MS;
	let last = "no answer";
	let fresh = false;
	for (let turn = 0; ; turn++) {
		ask.signal?.throwIfAborted();
		try {
			const answer = await fetch(new URL(path, portal.url), {
				method: ask.method ?? "GET",
				headers: { cookie: await portal.cookie(fresh) },
				redirect: "manual",
				...(ask.body === undefined ? {} : { body: ask.body as BodyInit }),
				...(ask.signal === undefined ? {} : { signal: ask.signal }),
			});
			fresh = false;
			if (answer.headers.has("x-pi-orb") && answer.status !== 500) return answer;
			last = `${answer.status} ${answer.headers.get("x-amp-portal-error") ?? ""}`.trim();
			await answer.body?.cancel();
			fresh = [301, 302, 303, 307, 401, 403].includes(answer.status);
		} catch (error) {
			if (error instanceof PortalError) throw error;
			ask.signal?.throwIfAborted();
			last =
				error instanceof Error
					? String((error.cause as Error | undefined)?.message ?? error.message)
					: String(error);
		}
		if (Date.now() > until) throw new PortalError(`The orb didn't answer: ${last}`);
		await wait(Math.min(200 * 2 ** turn, 3000), ask.signal);
	}
}

/** Splits a stream into whole frames, each with its type, id and (for a request) operation. */
function frames(give: (frame: Uint8Array, type: number, id: number, op: string | undefined) => void) {
	let rest: Buffer = Buffer.alloc(0);
	return (chunk: Uint8Array) => {
		rest = rest.length > 0 ? Buffer.concat([rest, chunk]) : Buffer.from(chunk);
		while (rest.length >= 13) {
			const size = 4 + rest.readUInt32BE(0);
			if (rest.length < size) break;
			const type = rest[4] as number;
			const json = 13 + rest.readUInt32BE(9);
			const op = type === 1 ? (JSON.parse(rest.toString("utf8", 13, json)) as { op?: string }).op : undefined;
			give(rest.subarray(0, size), type, rest.readUInt32BE(5), op);
			rest = rest.subarray(size);
		}
	};
}

/** Opens the byte stream to a new daemon (`sha`, already there) in the orb behind `portal`, for pi-env's `token`. */
export async function openLink(
	portal: Portal,
	sha: string,
	token: string,
	events: TransportEvents,
	starting?: AbortSignal,
	pingMs = PING_MS,
): Promise<Transport> {
	const id = randomUUID();
	const over = new AbortController();
	const path = (name: string, more: string) => `/${name}?id=${id}&${more}`;
	const opened = await askPortal(portal, path("open", `sha=${sha}&token=${token}`), {
		method: "POST",
		...(starting === undefined ? {} : { signal: starting }),
	});
	await opened.body?.cancel();

	/** Commands running there: the only work that may be silent for long. */
	const running = new Set<number>();
	const queue: Uint8Array[] = [];
	let [got, told, sent] = [0, 0, 0];
	let [moved, wanted, asked] = [Date.now(), Date.now(), Date.now()];
	let [listening, writing] = [false, false];
	const busy = () =>
		running.size > 0 || queue.length > 0 || (Date.now() - moved < QUIET_MS && Date.now() - wanted < WATCHED_MS);
	const end = (why: string) => {
		if (over.signal.aborted) return;
		over.abort();
		clearInterval(pings);
		events.end(why);
	};
	const failed = (error: unknown) => end(error instanceof Error ? error.message : String(error));

	let synced = false;
	// Whole frames only: the pings made here go between them, never into one that is half here.
	const heard = frames((frame, type, request) => {
		if (type === 2 || type === 3) running.delete(request);
		events.data(frame);
	});
	const listen = async () => {
		if (listening) return;
		listening = true;
		try {
			while (!over.signal.aborted && busy()) {
				asked = Date.now();
				const answer = await askPortal(portal, path("out", `from=${got}`), { signal: over.signal });
				if (answer.status === 410) return end("The orb's connection ended");
				let first = true;
				try {
					for await (const part of answer.body as unknown as AsyncIterable<Uint8Array>) {
						const bytes = first ? part.subarray(1) : part;
						first = false;
						if (bytes.length === 0) continue;
						got += bytes.length;
						moved = Date.now();
						if (synced) heard(bytes);
						else {
							// The line before the frames comes whole or in parts; frames begin after its end.
							const line = bytes.indexOf(10);
							synced = line >= 0;
							events.data(synced ? bytes.subarray(0, line + 1) : bytes);
							if (synced) heard(bytes.subarray(line + 1));
						}
					}
				} catch {
					// Cut on the way: ask again from where it stopped.
				}
				await wait(50, over.signal);
			}
		} catch (error) {
			failed(error);
		} finally {
			listening = false;
		}
	};
	const send = async () => {
		if (writing) return;
		writing = true;
		try {
			while (queue.length > 0 && !over.signal.aborted) {
				// A body of a few megabytes at most, always of whole frames.
				let [count, size] = [0, 0];
				while (count < queue.length && (count === 0 || size + (queue[count] as Uint8Array).length < 4_000_000))
					size += (queue[count++] as Uint8Array).length;
				const body = Buffer.concat(queue.slice(0, count));
				asked = Date.now();
				told = got;
				const answer = await askPortal(portal, path("in", `from=${sent}&seen=${got}`), {
					method: "POST",
					body,
					signal: over.signal,
				});
				await answer.body?.cancel();
				if (!answer.ok) return end(`The orb's connection ended (${answer.status})`);
				sent += body.length;
				queue.splice(0, count);
			}
		} catch (error) {
			failed(error);
		} finally {
			writing = false;
		}
	};
	const pings = setInterval(() => {
		events.data(PING_FRAME);
		// What an open answer brought is told now and then, so the bridge needn't keep it; also what holds an orb awake.
		if ((got - told > KEPT && busy()) || (running.size > 0 && Date.now() - asked > AWAKE_MS)) {
			asked = Date.now();
			told = got;
			void askPortal(portal, path("in", `from=${sent}&seen=${got}`), { method: "POST", signal: over.signal }).then(
				(answer) => answer.body?.cancel(),
				() => {},
			);
		}
	}, pingMs);
	const said = frames((frame, type, request, op) => {
		if (type === PING) return;
		if (op === "exec") running.add(request);
		queue.push(frame);
		moved = Date.now();
		wanted = moved;
		void send();
		void listen();
	});
	void listen();
	return {
		write: said,
		close: async () => {
			if (over.signal.aborted) return;
			over.abort();
			clearInterval(pings);
			// Not worth waking an orb for: a paused one's daemon is ended by whoever wakes it next.
			if (!busy()) return;
			await fetch(new URL(path("close", ""), portal.url), {
				method: "POST",
				headers: { cookie: await portal.cookie(false) },
				signal: AbortSignal.timeout(3000),
			}).catch(() => {});
		},
	};
}
