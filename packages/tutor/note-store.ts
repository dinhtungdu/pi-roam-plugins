// Which topics have a note, whose it is, the open question in it, and how far its keeper is. Server code of this plugin
// only: it checks no caller. The note itself is the learner's file; nothing of it is kept here but the answer last seen.
import {
	eq,
	type FacetHost,
	int,
	method,
	nullable,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { TopicId } from "./contract.ts";
import { tutorPlugin } from "./plugin.ts";

const LINKED = {
	topic: TopicId,
	/** Where the topic was opened: its lessons are made there. */
	workspace: WorkspaceId,
	/** Who learns it: an answer in the note is theirs. */
	person: PersonId,
	personName: str(),
	/** The note's full path, `""` until it is made. */
	path: str(),
	/** The open question in it, `""` for none. */
	question: str(),
	/** What stood under the question when last looked at: anything else is a new answer. */
	seen: str(),
};
export const Linked = obj(LINKED);
export type Linked = Static<typeof Linked>;

const KEEPING = {
	topic: TopicId,
	/** The background session that keeps the note, once there is one. */
	session: nullable(WorkspaceId),
	/** When something the note lacks was last learned (epoch ms); 0: nothing. */
	dueAt: int(),
	/** When the keeper was last given work it hasn't finished; 0: none. */
	since: int(),
	/** When an answer from the note was last handed over; 0: never. */
	answeredAt: int(),
};
export const Keeping = obj(KEEPING);
export type Keeping = Static<typeof Keeping>;

const LinkedRows = tutorPlugin.table("notes", { version: 1, columns: LINKED, key: ["topic"] });
const KeepingRows = tutorPlugin.table("note-keeping", {
	version: 1,
	columns: { ...KEEPING, session: opt(WorkspaceId) },
	key: ["topic"],
});

const ofTopic = { one: obj({ topic: TopicId }), all: obj({}) };

export const NoteStore = tutorPlugin.local("note-store", {
	version: 1,
	params: {},
	members: {
		linked: queries(Linked, ofTopic),
		keeping: queries(Keeping, ofTopic),
		link: method(Linked),
		/** Changes what is given of how a topic's note is kept. */
		change: method(
			obj({
				topic: TopicId,
				session: opt(WorkspaceId),
				dueAt: opt(int()),
				since: opt(int()),
				answeredAt: opt(int()),
			}),
		),
		/** The keeper finished: what was due when it began is in the note; what came since stays due. */
		done: method(obj({ topic: TopicId })),
		clear: method(obj({ topic: TopicId })),
	},
});

export function serveNoteStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(NoteStore, (_params, self) => {
		const linked = self.table(LinkedRows);
		const keeping = self.table(KeepingRows);
		return {
			linked: self.queries(
				linked,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ topic }: { topic: TopicId }) => query(LinkedRows).where((row) => eq(row.topic, topic)),
					all: (_params: Record<string, never>) => query(LinkedRows).orderBy((row) => row.topic, "asc"),
				},
			),
			keeping: self.queries(
				keeping,
				{ map: (row) => ({ ...row, session: row.session ?? null }) },
				{
					one: ({ topic }: { topic: TopicId }) => query(KeepingRows).where((row) => eq(row.topic, topic)),
					all: (_params: Record<string, never>) => query(KeepingRows).orderBy((row) => row.topic, "asc"),
				},
			),
			link: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(linked, row);
					return null;
				}, ctx),
			change: ({ topic, ...change }, ctx) =>
				self.tx(async (tx) => {
					const now = (await tx.get(keeping, { topic })) ?? NOTHING;
					tx.put(keeping, { ...now, ...change, topic });
					return null;
				}, ctx),
			done: ({ topic }, ctx) =>
				self.tx(async (tx) => {
					const now = await tx.get(keeping, { topic });
					if (now === undefined) return null;
					tx.put(keeping, { ...now, since: 0, dueAt: now.dueAt > now.since ? now.dueAt : 0 });
					return null;
				}, ctx),
			clear: ({ topic }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(linked, { topic });
					tx.delete(keeping, { topic });
					return null;
				}, ctx),
		};
	});
}

const NOTHING = { dueAt: 0, since: 0, answeredAt: 0 };
