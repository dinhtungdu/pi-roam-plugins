// The items of everyone's list. Server code of this plugin only: it checks no caller.
import {
	arr,
	bool,
	eq,
	type FacetHost,
	int,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { endOf, type Kind } from "./contract.ts";
import { scratchPlugin } from "./plugin.ts";

/** `gone`: when it was deleted (epoch ms), 0 while it is there. */
const COLUMNS = {
	person: PersonId,
	id: str(),
	at: int(),
	from: str(),
	kind: str(),
	text: str(),
	name: str(),
	type: str(),
	size: int(),
	pinned: bool(),
	gone: int(),
};
export const Row = obj(COLUMNS);
export type Row = Static<typeof Row>;
const Items = scratchPlugin.table("items", { version: 1, columns: COLUMNS, key: ["person", "id"] });

/** How long a deleted item can be taken back. */
export const UNDO_MS = 60 * 1000;

export const Store = scratchPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		items: queries(Row, { of: obj({ person: PersonId }), one: obj({ person: PersonId, id: str() }) }),
		put: method(Row),
		/** Deletes what has had its time, and answers the ids of the files among it, whose bytes go too. */
		sweep: method(obj({ now: int() }), arr(str())),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const items = self.table(Items);
		return {
			items: self.queries(
				items,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ person }: { person: PersonId }) =>
						query(Items)
							.where((row) => eq(row.person, person))
							.orderBy((row) => row.at, "desc"),
					one: ({ person, id }: { person: PersonId; id: string }) =>
						query(Items)
							.where((row) => eq(row.person, person))
							.where((row) => eq(row.id, id)),
				},
			),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(items, row);
					return null;
				}, ctx),
			sweep: ({ now }, ctx) =>
				self.tx(async (tx) => {
					const old: Row[] = [];
					for await (const row of tx.rows(items, query(Items))) if (overAt(row, now)) old.push(row);
					for (const { person, id } of old) tx.delete(items, { person, id });
					return old.filter((row) => row.kind === "file").map((row) => row.id);
				}, ctx),
		};
	});
}

/** Whether `row` has had its time at `now`: its day (or hour) is over, or its minute to be taken back. */
export const overAt = (row: Row, now: number): boolean =>
	row.gone > 0 ? now - row.gone > UNDO_MS : endOf({ ...row, kind: row.kind as Kind }) <= now;
