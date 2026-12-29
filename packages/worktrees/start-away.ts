// What `tung.worktrees` asks of other plugins' pages: whether the start page has a machine picked where a new session gets
// no copy (an orb), so the Worktree switch hides meanwhile. Each says so through a component of Pi's own `Components`.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

export type StartAwayProps = {
	/** The place the start page begins a session in. */
	readonly workspace: WorkspaceId;
	/** Draws it; `away`: what is picked now gets no copy. */
	readonly children: (away: boolean) => ReactNode;
};

/** What the names of all of them begin with, among the components plugins offer each other. */
export const START_AWAY = "tung.worktrees.start-away.";

/** `away` as the web facet of plugin `whose` contributes it, to Pi's own `Components`. */
export const startAway = (whose: string, away: (props: StartAwayProps) => ReactNode): ReturnType<typeof componentOf> =>
	componentOf({ name: `${START_AWAY}${whose}` }, away);
