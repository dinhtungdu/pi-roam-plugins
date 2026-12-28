// Which session has which orb, and where the next session starts in one. Server code of this plugin only.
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
import type { Now } from "./contract.ts";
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

const ARMED = { workspace: WorkspaceId, at: int() };

/** A place's own folder on this Mac, as last seen: its sessions may start in an orb by default, which names no folder. */
const SOURCE = { workspace: WorkspaceId, machine: str(), folder: str() };

const Orbs = orbsPlugin.table("orbs", { version: 1, columns: ROW, key: ["session"] });
const Armed = orbsPlugin.table("armed", { version: 1, columns: ARMED, key: ["workspace"] });
const Sources = orbsPlugin.table("sources", { version: 1, columns: SOURCE, key: ["workspace"] });

export const OrbStore = orbsPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		orbs: queries(OrbRow, { one: obj({ session: SessionId }), of: obj({ thing: str() }), all: obj({}) }),
		armed: queries(obj(ARMED), { one: obj({ workspace: WorkspaceId }) }),
		sources: queries(obj(SOURCE), { one: obj({ workspace: WorkspaceId }) }),
		remember: method(obj(SOURCE)),
		put: method(OrbRow),
		drop: method(obj({ session: SessionId })),
		arm: method(obj(ARMED)),
		disarm: method(obj({ workspace: WorkspaceId })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(OrbStore, (_params, self) => {
		const orbs = self.table(Orbs);
		const armed = self.table(Armed);
		const sources = self.table(Sources);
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
			armed: self.queries(
				armed,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ workspace }: { workspace: WorkspaceId }) =>
						query(Armed).where((row) => eq(row.workspace, workspace)),
				},
			),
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
			arm: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(armed, row);
					return null;
				}, ctx),
			disarm: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(armed, key);
					return null;
				}, ctx),
		};
	});
}
