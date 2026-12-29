// What this plugin tells `tung.worktrees`: a session with an orb moves there before a copy on this Mac would be made, and looking
// at its work by the hour would keep the orb awake. With that plugin off nothing reads it, and the orb is started all the
// same (`keeper.ts`).
//
// A copy of `MovesFirst` in packages/worktrees/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/worktrees.test.ts` holds the two to each other.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type KindName,
	type PiRoamPrincipal,
	plugin,
	type SessionId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { OrbKind } from "./contract.ts";
import { Keeper } from "./keeper.ts";
import { orbsPlugin } from "./plugin.ts";

const worktrees = plugin("tung.worktrees");
export type MovesFirst = {
	readonly machine: KindName;
	before(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<void>;
	/** The folder new sessions of `workspace` work in when they don't take this machine; `undefined`: none known. */
	folderOf(
		workspace: WorkspaceId,
		ctx: Ctx<PiRoamPrincipal>,
	): Promise<{ readonly machine: MachineId; readonly folder: string } | undefined>;
};
export const MovesFirst = worktrees.registry<MovesFirst, readonly MovesFirst[]>("moves-first", { version: 1 });

export function tellWorktrees(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, orbsPlugin.id("worktrees"), (self) => {
		const keeper = self.get(Keeper, {});
		self.contribute(MovesFirst, {
			machine: OrbKind.name,
			before: async (session, ctx) => {
				await keeper.starting({ session }, ctx);
			},
			folderOf: async (workspace, ctx) => {
				const { at } = await keeper.folder({ workspace }, ctx);
				return at === null ? undefined : { machine: at.machine as MachineId, folder: at.folder };
			},
		});
	});
}
