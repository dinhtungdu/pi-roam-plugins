// Which session has which orb, and the folders of the places they start in. Server code of this plugin only.
import {
	eq,
	type FacetHost,
	int,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type Now, Size } from "./contract.ts";
import { orbsPlugin } from "./plugin.ts";

const ROW = {
	session: SessionId,
	/** Its machine in Pi, its thread at Amp and its portal; `""` until there is one. */
	thing: str(),
	thread: str(),
	url: str(),
	/** Where the project is there, and what it is cloned from; `""`: nothing. */
	folder: str(),
	from: str(),
	branch: str(),
	/** Where the session would work without it. */
	backMachine: str(),
	backFolder: str(),
	step: str<Now["step"]>(),
	problem: str(),
	/** Its thread is archived with its session, and no request wakes it: 1. */
	away: int(),
};
export const OrbRow = obj(ROW);
export type OrbRow = Static<typeof OrbRow>;

/** A place's own folder on this Mac, as last seen: its sessions may start in an orb by default, which names no folder. */
const SOURCE = { workspace: WorkspaceId, machine: str(), folder: str() };

/** One row: how large new orbs are. */
const CHOSEN = { id: str(), size: str<Size>() };
const Chosen = orbsPlugin.table("chosen", { version: 1, columns: CHOSEN, key: ["id"] });

/** The size chosen for the next session of a place, and when: it is for that one alone. */
const NEXT = { workspace: WorkspaceId, size: str<Size>(), at: int() };
const Next = orbsPlugin.table("next", { version: 1, columns: NEXT, key: ["workspace"] });

const Orbs = orbsPlugin.table("orbs", { version: 1, columns: ROW, key: ["session"] });
const Sources = orbsPlugin.table("sources", { version: 1, columns: SOURCE, key: ["workspace"] });

export const OrbStore = orbsPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		orbs: queries(OrbRow, { one: obj({ session: SessionId }), of: obj({ thing: str() }), all: obj({}) }),
		sources: queries(obj(SOURCE), { one: obj({ workspace: WorkspaceId }) }),
		remember: method(obj(SOURCE)),
		chosen: queries(obj(CHOSEN), { all: obj({}) }),
		choose: method(obj({ size: Size })),
		next: queries(obj(NEXT), { one: obj({ workspace: WorkspaceId }) }),
		chooseNext: method(obj(NEXT)),
		forgetNext: method(obj({ workspace: WorkspaceId })),
		put: method(OrbRow),
		drop: method(obj({ session: SessionId })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(OrbStore, (_params, self) => {
		const orbs = self.table(Orbs);
		const sources = self.table(Sources);
		const chosen = self.table(Chosen);
		const next = self.table(Next);
		return {
			orbs: self.queries(
				orbs,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ session }: { session: SessionId }) => query(Orbs).where((row) => eq(row.session, session)),
					of: ({ thing }: { thing: string }) => query(Orbs).where((row) => eq(row.thing, thing)),
					all: (_params: Record<string, never>) => query(Orbs).orderBy((row) => row.session, "asc"),
				},
			),
			chosen: self.queries(
				chosen,
				{ map: (row) => ({ ...row }) },
				{ all: (_params: Record<string, never>) => query(Chosen) },
			),
			choose: ({ size }, ctx) =>
				self.tx(async (tx) => {
					tx.put(chosen, { id: "size", size });
					return null;
				}, ctx),
			next: self.queries(
				next,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ workspace }: { workspace: WorkspaceId }) =>
						query(Next).where((row) => eq(row.workspace, workspace)),
				},
			),
			chooseNext: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(next, row);
					return null;
				}, ctx),
			forgetNext: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(next, key);
					return null;
				}, ctx),
			sources: self.queries(
				sources,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ workspace }: { workspace: WorkspaceId }) =>
						query(Sources).where((row) => eq(row.workspace, workspace)),
				},
			),
			remember: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(sources, row);
					return null;
				}, ctx),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(orbs, row);
					return null;
				}, ctx),
			drop: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(orbs, key);
					return null;
				}, ctx),
		};
	});
}
