// A copy of `ArchiveHolds` in packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it: what keeps a session out of the Archive there. With that plugin off nothing reads it. The same file in packages/assistants, packages/coordinator.
import { type Ctx, type PiRoamPrincipal, plugin, type SessionId } from "@earendil-works/pi-roam/v1";

export type ArchiveHolds = { holds(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> };
export const ArchiveHolds = plugin("tung.replies").registry<ArchiveHolds, readonly ArchiveHolds[]>("archive-holds", {
	version: 1,
});
