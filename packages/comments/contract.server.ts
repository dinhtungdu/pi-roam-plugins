// The kinds of things that can be commented on and kept as a file, for other plugins to add theirs.
import type { Ctx, KindName, PiRoamPrincipal, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { commentsPlugin } from "./plugin.ts";

export type PageFile = {
	readonly kind: KindName;
	/** The ending and type of its file, and its text as the server reads it. */
	readonly ending: string;
	readonly type: string;
	readonly text: (
		at: { readonly workspace: WorkspaceId; readonly thing: ThingId },
		ctx: Ctx<PiRoamPrincipal>,
	) => Promise<string>;
};

export const PageFiles = commentsPlugin.registry<PageFile, readonly PageFile[]>("files", { version: 1 });
