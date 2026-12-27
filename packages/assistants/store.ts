// Whose assistant lives in which session. Server code of this plugin only: it checks no caller.
import {
	bool,
	eq,
	type FacetHost,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { assistantsPlugin } from "./plugin.ts";

/** `ready`: he has all he needs there; else the next call goes on with it. */
const HOUSE = { person: PersonId, character: str(), session: SessionId, thing: str() };
export const HouseRow = obj({ ...HOUSE, ready: bool() });
export type HouseRow = Static<typeof HouseRow>;
const Rows = assistantsPlugin.table("houses", {
	version: 1,
	columns: { ...HOUSE, ready: bool() },
	key: ["person", "character"],
});

export const Houses = assistantsPlugin.local("houses", {
	version: 1,
	params: {},
	members: { rows: queries(HouseRow, { all: obj({}), of: obj({ person: PersonId }) }), put: method(HouseRow) },
});

export function serveHouses(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Houses, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{ map: (row) => ({ ...row }) },
				{
					all: (_params: Record<string, never>) => query(Rows).orderBy((row) => row.person, "asc"),
					of: ({ person }: { person: PersonId }) => query(Rows).where((row) => eq(row.person, person)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, row);
					return null;
				}, ctx),
		};
	});
}
