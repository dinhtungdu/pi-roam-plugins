// The sessions the tutor made: lessons and note keepers. Kept so that other plugins can be told of them: in both what
// comes next is the learner's own to think of, or nobody's, so suggested replies are off there until the learner turns
// them on. Server code of this plugin only: it checks no caller.
//
// A copy of `OffAtFirst` in packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/tutor.test.ts` holds the two to each other. With that plugin off nothing reads it.
import {
	contribute,
	type FacetHost,
	method,
	obj,
	type PiRoamPrincipal,
	plugin,
	queries,
	query,
	SessionId,
} from "@earendil-works/pi-roam/v1";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { TopicId } from "./contract.ts";
import { tutorPlugin } from "./plugin.ts";

export type OffAtFirst = readonly { readonly session: SessionId }[];
export const OffAtFirst = plugin("tung.replies").registry<OffAtFirst, OffAtFirst>("off-at-first", { version: 1 });

/** At most as many sessions are told of, the newest first. */
const MAX = 1_000;

const MADE = { session: SessionId, topic: TopicId };
const Made = obj(MADE);
const Rows = tutorPlugin.table("sessions", {
	version: 1,
	columns: MADE,
	key: ["session"],
	indexes: { by_topic: ["topic"] },
});

export const TutorSessions = tutorPlugin.local("sessions", {
	version: 1,
	params: {},
	members: {
		made: queries(Made, { all: obj({}) }),
		add: method(Made),
		drop: method(obj({ session: SessionId })),
	},
});

export function serveSessions(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(TutorSessions, (_params, self) => {
		const rows = self.table(Rows);
		return {
			made: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{
					// A session's id begins with when it was made.
					all: (_params: Record<string, never>) => query(Rows).orderBy((row) => row.session, "desc"),
				},
			),
			add: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
			drop: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { session });
					return null;
				}, ctx),
		};
	});
	contribute(host, tutorPlugin.id("sessions-told"), (self) => {
		const sessions = self.get(TutorSessions, {});
		self.contribute(
			OffAtFirst,
			self.derive([self.liveQuery(sessions.made.all, {}, { first: MAX })], ([{ rows }]) =>
				rows.map(({ session }) => ({ session })),
			),
		);
		self.contribute(SessionRemoved, async (session, ctx) => void (await sessions.drop({ session }, ctx)));
	});
}
