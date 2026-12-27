// Whose assistant lives in which session. Server code of this plugin only: it checks no caller.
import {
	bool,
	eq,
	type FacetHost,
	method,
	nullable,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { Looking } from "./contract.ts";
import { assistantsPlugin } from "./plugin.ts";

/**
 * `thing`: a part of the plugin's that stood in his session until 27 December 2026, where people saw it; `""`: none.
 * `ready`: he has all he needs there; else the next call goes on with it.
 */
const HOUSE = { person: PersonId, character: str(), session: SessionId, thing: str() };
export const HouseRow = obj({ ...HOUSE, ready: bool() });
export type HouseRow = Static<typeof HouseRow>;
const Rows = assistantsPlugin.table("houses", {
	version: 1,
	columns: { ...HOUSE, ready: bool() },
	key: ["person", "character"],
});

/** What the person whose assistant lives in `at` has in front of them. */
const Lookings = assistantsPlugin.table("lookings", {
	version: 1,
	columns: { at: SessionId, address: str(), title: str(), session: str(), selected: str() },
	key: ["at"],
});

export const Houses = assistantsPlugin.local("houses", {
	version: 1,
	params: {},
	members: {
		rows: queries(HouseRow, { all: obj({}), of: obj({ person: PersonId }), at: obj({ session: SessionId }) }),
		put: method(HouseRow),
		lookings: queries(Looking, { at: obj({ session: SessionId }) }),
		look: method(obj({ session: SessionId, looking: nullable(Looking) })),
	},
});

export function serveHouses(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Houses, (_params, self) => {
		const rows = self.table(Rows);
		const lookings = self.table(Lookings);
		return {
			rows: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{
					all: (_params: Record<string, never>) => query(Rows).orderBy((row) => row.person, "asc"),
					of: ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person)),
					at: ({ session }: { session: SessionId }) => query(Rows).where((row) => eq(row.session, session)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
			lookings: self.queries(
				lookings,
				{ map: ({ address, title, session, selected }) => ({ address, title, session, selected }) },
				{ at: ({ session }: { session: SessionId }) => query(Lookings).where((row) => eq(row.at, session)) },
			),
			look: ({ session, looking }, ctx) =>
				self.tx(async (tx) => {
					if (looking === null) tx.delete(lookings, { at: session });
					else tx.put(lookings, { at: session, ...looking });
					return null;
				}, ctx),
		};
	});
}
