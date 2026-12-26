// What can be done with any place, a coordinator or a thread, by the reader's rights: share it, rename it, put it in the
// Archive, with the way back said at the top of the page.

import type { Context, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArchiveIcon,
	EditIcon,
	ManageDialog,
	PersonAddIcon,
	useLinks,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { say } from "./done.tsx";
import type { Act } from "./head.tsx";
import { messages } from "./messages.ts";

const INFO = ["info"] as const;
const NO_READ = [] as const;
const SHARE = "share";

/** The acts on `workspace`; `leave`: goes where the reader is once it is in the Archive. */
export function usePlaceActs(
	workspace: WorkspaceId,
	leave: () => void,
): { readonly acts: readonly Act[]; readonly dialog: ReactNode } {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const own = useWorkspace(workspace, INFO);
	const info = own.kind === "ready" ? own.held.data.info : undefined;
	const above = useWorkspace(info?.parent ?? undefined, NO_READ);
	const parent = info?.parent ?? undefined;
	const move = above.kind === "ready" ? above.held.can.move : undefined;
	const names = own.kind === "ready" ? own.held.can.rename : undefined;
	const archive: Act[] =
		move === undefined || parent === undefined
			? []
			: [
					{
						id: "archive",
						label: t("archive"),
						Icon: ArchiveIcon,
						kind: "run",
						run: async (ctx) => {
							leave();
							await move.archiveWorkspace({ workspace, archived: true }, ctx);
							say({ done: { said: messages.message("archived"), useUndo: backTo(workspace, parent) } });
						},
					},
				];
	const rename: Act[] =
		names === undefined
			? []
			: [
					{
						id: "rename",
						label: t("rename"),
						Icon: EditIcon,
						kind: "rename",
						rename: (name, ctx) => names.setName({ name }, ctx),
					},
				];
	return {
		acts: [
			{ id: "share", label: t("share"), Icon: PersonAddIcon, kind: "open", open: () => sheet.open(SHARE) },
			...rename,
			...archive,
		],
		dialog: sheet.isOpen(SHARE) ? <ManageDialog onClose={sheet.close} workspace={workspace} /> : null,
	};
}

/** Out of the Archive again, and open: by the reader's rights at the place above. */
const backTo =
	(workspace: WorkspaceId, parent: WorkspaceId) => (): ((ctx: Context) => Promise<unknown>) | undefined => {
		const above = useWorkspace(parent, NO_READ);
		const links = useLinks();
		const move = above.kind === "ready" ? above.held.can.move : undefined;
		if (move === undefined) return undefined;
		return async (ctx) => {
			await move.archiveWorkspace({ workspace, archived: false }, ctx);
			links.open({ kind: "workspace", workspace });
		};
	};
