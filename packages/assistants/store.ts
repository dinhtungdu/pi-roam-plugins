// Whose assistant lives in which session. Server code of this plugin only: it checks no caller.
import {
	bool,
	eq,
	type FacetHost,
	int,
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
import { Ability, AT_FIRST, type May, Say } from "./abilities.ts";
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

/** The person's say where it isn't as at first. */
const Says = assistantsPlugin.table("says", {
	version: 1,
	columns: { at: SessionId, ability: str(), say: str() },
	key: ["at", "ability"],
});
const SayRow = obj({ at: SessionId, ability: Ability, say: Say });

/**
 * The sessions someone looks after: `by`, whose session; `seen`, when the last answer of it he was told of came (epoch ms), so that
 * none is told twice, or missed while Pi was off; `asking`: it had put up a card when he last heard of it.
 */
const CARE = { session: SessionId, by: SessionId, task: str(), rounds: int(), seen: int() };
export const CareRow = obj({ ...CARE, asking: bool() });
export type CareRow = Static<typeof CareRow>;
const Cares = assistantsPlugin.table("cares", {
	version: 1,
	columns: { ...CARE, asking: bool() },
	key: ["session"],
	indexes: { by_by: ["by"] },
});

export const Houses = assistantsPlugin.local("houses", {
	version: 1,
	params: {},
	members: {
		rows: queries(HouseRow, { all: obj({}), of: obj({ person: PersonId }), at: obj({ session: SessionId }) }),
		put: method(HouseRow),
		lookings: queries(Looking, { at: obj({ session: SessionId }) }),
		look: method(obj({ session: SessionId, looking: nullable(Looking) })),
		says: queries(SayRow, { all: obj({}), at: obj({ session: SessionId }) }),
		allow: method(SayRow),
		cares: queries(CareRow, { all: obj({}), of: obj({ by: SessionId }), one: obj({ session: SessionId }) }),
		care: method(CareRow),
		letGo: method(obj({ session: SessionId })),
	},
});

export function serveHouses(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Houses, (_params, self) => {
		const rows = self.table(Rows);
		const lookings = self.table(Lookings);
		const says = self.table(Says);
		const cares = self.table(Cares);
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
			says: self.queries(
				says,
				{ map: (row) => ({ ...row }) as Static<typeof SayRow> },
				{
					all: (_params: Record<string, never>) => query(Says).orderBy((row) => row.at, "asc"),
					at: ({ session }: { session: SessionId }) => query(Says).where((row) => eq(row.at, session)),
				},
			),
			allow: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(says, row);
					return null;
				}, ctx),
			cares: self.queries(
				cares,
				{ map: (row) => ({ ...row }) },
				{
					all: (_params: Record<string, never>) => query(Cares).orderBy((row) => row.session, "asc"),
					of: ({ by }: { by: SessionId }) => query(Cares).where((row) => eq(row.by, by)),
					one: ({ session }: { session: SessionId }) => query(Cares).where((row) => eq(row.session, session)),
				},
			),
			care: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(cares, row);
					return null;
				}, ctx),
			letGo: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(cares, { session });
					return null;
				}, ctx),
		};
	});
}

/** What he may do whose session is `at`, by what the person said. */
export const mayOf = (
	at: SessionId,
	said: readonly { readonly at: SessionId; readonly ability: Ability; readonly say: Say }[],
	first: Partial<May> = {},
): May => ({
	...AT_FIRST,
	...Object.fromEntries(Object.entries(first).filter(([, say]) => say !== undefined)),
	...Object.fromEntries(said.filter((one) => one.at === at).map(({ ability, say }) => [ability, say])),
});
