// Which session has which worktree, which repositories have a spare, and how a session's work stood. Server code of this
// plugin only: it checks no caller.
import {
	arr,
	eq,
	type FacetHost,
	type FolderPath,
	int,
	method,
	obj,
	or,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { Ending } from "./contract.ts";
import { worktreesPlugin } from "./plugin.ts";

const TREE = {
	session: SessionId,
	machine: str<MachineId>(),
	/** The repository's main folder. */
	root: str(),
	/** The worktree's folder, `""` when none could be made. */
	path: str(),
	name: str(),
	branch: str(),
	base: str(),
	/** Where the session worked before: it goes back there. */
	home: str<FolderPath>(),
	problem: str(),
};
export const Tree = obj(TREE);
export type Tree = Static<typeof Tree>;

const SPARE = {
	machine: str<MachineId>(),
	root: str(),
	/** A place the machine is reached through. */
	workspace: WorkspaceId,
	/** When a worktree of it was last made or got ready (epoch ms). */
	usedAt: int(),
};
export const Spare = obj(SPARE);
export type Spare = Static<typeof Spare>;

/** A session whose work went out as a pull request, and the comments its agent was sent: their ids, a space between. */
const REQUEST = { session: SessionId, comments: str() };
const Request = obj(REQUEST);

/** How a session's work stood when last looked at, and the commit it was then. */
const ENDING = { session: SessionId, base: str(), head: str(), at: str<Ending["at"]>(), number: int() };
export const KeptEnding = obj(ENDING);
export type KeptEnding = Static<typeof KeptEnding>;

const Endings = worktreesPlugin.table("endings", { version: 1, columns: ENDING, key: ["session"] });
const Trees = worktreesPlugin.table("trees", { version: 1, columns: TREE, key: ["session"] });
const Spares = worktreesPlugin.table("spares", { version: 1, columns: SPARE, key: ["machine", "root"] });
const Requests = worktreesPlugin.table("requests", { version: 1, columns: REQUEST, key: ["session"] });

export const TreeStore = worktreesPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		trees: queries(Tree, { one: obj({ session: SessionId }), all: obj({}) }),
		spares: queries(Spare, { all: obj({}) }),
		requests: queries(Request, { one: obj({ session: SessionId }) }),
		endings: queries(KeptEnding, { one: obj({ session: SessionId }), shipped: obj({}) }),
		putEnding: method(KeptEnding),
		dropEnding: method(obj({ session: SessionId })),
		put: method(Tree),
		drop: method(obj({ session: SessionId })),
		putSpare: method(Spare),
		dropSpare: method(obj({ machine: str<MachineId>(), root: str() })),
		hear: method(obj({ session: SessionId, comments: arr(str()) })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(TreeStore, (_params, self) => {
		const trees = self.table(Trees);
		const spares = self.table(Spares);
		const requests = self.table(Requests);
		const endings = self.table(Endings);
		return {
			trees: self.queries(
				trees,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ session }: { session: SessionId }) => query(Trees).where((row) => eq(row.session, session)),
					all: (_params: Record<string, never>) => query(Trees).orderBy((row) => row.session, "asc"),
				},
			),
			spares: self.queries(
				spares,
				{ map: (row) => ({ ...row }) },
				{ all: (_params: Record<string, never>) => query(Spares).orderBy((row) => row.root, "asc") },
			),
			requests: self.queries(
				requests,
				{ map: (row) => ({ ...row }) },
				{ one: ({ session }: { session: SessionId }) => query(Requests).where((row) => eq(row.session, session)) },
			),
			endings: self.queries(
				endings,
				{ map: (row) => ({ ...row }) },
				{
					one: ({ session }: { session: SessionId }) => query(Endings).where((row) => eq(row.session, session)),
					shipped: (_params: Record<string, never>) =>
						query(Endings)
							.where((row) => or(eq(row.at, "landed"), eq(row.at, "sent"), eq(row.at, "merged")))
							.orderBy((row) => row.session, "desc"),
				},
			),
			putEnding: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(endings, row);
					return null;
				}, ctx),
			dropEnding: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(endings, key);
					return null;
				}, ctx),
			put: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(trees, row);
					return null;
				}, ctx),
			drop: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(trees, { session });
					tx.delete(requests, { session });
					tx.delete(endings, { session });
					return null;
				}, ctx),
			putSpare: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(spares, row);
					return null;
				}, ctx),
			dropSpare: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(spares, key);
					return null;
				}, ctx),
			hear: ({ session, comments }, ctx) =>
				self.tx(async (tx) => {
					const before = (await tx.get(requests, { session }))?.comments.split(" ") ?? [];
					tx.put(requests, { session, comments: [...new Set([...before, ...comments])].join(" ") });
					return null;
				}, ctx),
		};
	});
}
