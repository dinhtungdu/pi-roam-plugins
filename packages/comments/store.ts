// The threads and what was said in them. Server code of this plugin only: it checks no caller.
import {
	arr,
	bool,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	json,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
	ThingId,
} from "@earendil-works/pi-roam/v1";
import { InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { Anchor, Asked } from "./contract.ts";
import { commentsPlugin } from "./plugin.ts";

const v1 = { version: 1 } as const;
const THREAD = {
	id: str(),
	thing: ThingId,
	anchor: json(Anchor, v1),
	done: bool(),
	waiting: json(arr(Asked), v1),
	at: EpochMs,
};
const ThreadRow = obj({ ...THREAD, anchor: Anchor, waiting: arr(Asked) });
export type ThreadRow = Static<typeof ThreadRow>;
const Threads = commentsPlugin.table("threads", {
	version: 1,
	columns: THREAD,
	key: ["id"],
	indexes: { by_thing: ["thing"] },
});

const MESSAGE = {
	id: str(),
	thread: str(),
	thing: ThingId,
	author: json(InputAuthor, v1),
	parts: json(arr(SendPart), v1),
	asked: json(arr(Asked), v1),
	at: EpochMs,
};
const MessageRow = obj({ ...MESSAGE, author: InputAuthor, parts: arr(SendPart), asked: arr(Asked) });
export type MessageRow = Static<typeof MessageRow>;
const Messages = commentsPlugin.table("messages", {
	version: 1,
	columns: MESSAGE,
	key: ["id"],
	indexes: { by_thing: ["thing"], by_thread: ["thread"] },
});

export const CommentStore = commentsPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		threads: queries(ThreadRow, { ofThing: obj({ thing: ThingId }), one: obj({ id: str() }) }),
		messages: queries(MessageRow, { ofThing: obj({ thing: ThingId }), ofThread: obj({ thread: str() }) }),
		put: method(ThreadRow),
		drop: method(obj({ thread: str(), message: str() })),
		say: method(MessageRow),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(CommentStore, (_params, self) => {
		const threads = self.table(Threads);
		const messages = self.table(Messages);
		return {
			threads: self.queries(
				threads,
				{ map: (row) => row, reads: ["id", "thing", "anchor", "done", "waiting", "at"] },
				{
					ofThing: ({ thing }) => query(Threads).where((row) => eq(row.thing, thing)),
					one: ({ id }) => query(Threads).where((row) => eq(row.id, id)),
				},
			),
			messages: self.queries(
				messages,
				{ map: (row) => row, reads: ["id", "thread", "thing", "author", "parts", "asked", "at"] },
				{
					ofThing: ({ thing }) => query(Messages).where((row) => eq(row.thing, thing)),
					ofThread: ({ thread }) => query(Messages).where((row) => eq(row.thread, thread)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(threads, row);
					return null;
				}, ctx),
			say: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(messages, { ...row, at: epochNow() });
					return null;
				}, ctx),
			/** Takes back a message that reached nobody, and its thread where it was the only one. */
			drop: ({ thread, message }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(messages, { id: message });
					if (thread !== "") tx.delete(threads, { id: thread });
					return null;
				}, ctx),
		};
	});
}
