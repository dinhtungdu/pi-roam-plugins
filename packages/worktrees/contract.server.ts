// What other plugins' server code may ask of a session's worktree. It checks no caller: whose session it is and who asks
// are the calling plugin's to know.
import {
	type Ctx,
	int,
	type KindName,
	method,
	obj,
	type PiRoamPrincipal,
	SessionId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { worktreesPlugin } from "./plugin.ts";

export const Worktrees = worktreesPlugin.local("worktrees", {
	version: 3,
	params: {},
	members: {
		/** What is in the session's worktree that the branch it came from doesn't have; nothing without a worktree. */
		standing: method(obj({ session: SessionId }), obj({ dirty: int(), ahead: int() })),
	},
});

/**
 * Moves a new session to a machine of its own before its copy would be made: alone there, it gets none at its start.
 * `before` does it for a session that wants it, once, and never refuses. A machine of kind `machine` sleeps while nobody
 * works there, so how the work stands is not looked at there by the hour.
 */
export type MovesFirst = {
	readonly machine: KindName;
	before(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<void>;
	/** The folder new sessions of `workspace` work in when they don't take this machine; `undefined`: none known. */
	folderOf(
		workspace: WorkspaceId,
		ctx: Ctx<PiRoamPrincipal>,
	): Promise<{ readonly machine: MachineId; readonly folder: string } | undefined>;
};
export const MovesFirst = worktreesPlugin.registry<MovesFirst, readonly MovesFirst[]>("moves-first", { version: 1 });
