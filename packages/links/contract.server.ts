// What a kind looks like to someone with only the link. Whoever owns a kind contributes its view; without one it has no public link.
import type { Ctx, KindName, PiRoamPrincipal, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { linksPlugin } from "./plugin.ts";

export type PublicView = {
	readonly kind: KindName;
	/**
	 * The page for a stranger, whole, as HTML. It is read as the server, which may read everything: give only what the link is for.
	 * It is shown in a sandbox: no sign-in, no storage, nothing of Pi's.
	 */
	page(at: { readonly workspace: WorkspaceId; readonly thing: ThingId }, ctx: Ctx<PiRoamPrincipal>): Promise<string>;
};

/** The kinds' public views; of two for a kind the first by plugin name. */
export const PublicViews = linksPlugin.registry<PublicView, readonly PublicView[]>("public-views", { version: 1 });
