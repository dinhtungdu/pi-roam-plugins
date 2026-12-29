// The custom views: what was made that the reader keeps as a tab beside Threads and Context. Which ones is their mark on
// the thing itself (`Tab`), as Pi keeps a pinned session, so a tab is no more than a link to it.

import { type Context, MyMarks, type SelectionRow, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld, useSelection } from "@earendil-works/pi-roam/v1/web";
import { Tab, TabThings } from "./contract.ts";

const NONE: readonly View[] = [];
const NO_READ = [] as const;

/** Something made that people open. */
export type View = SelectionRow<ThingId>;

/** The reader's views of `workspace`, the oldest first. */
export function useViews(workspace: WorkspaceId): readonly View[] {
	const views = useSelection(TabThings, { workspace });
	return views.kind === "ready" ? views.rows : NONE;
}

/** Keeps something made as a tab, or no longer; none until the reader's marks are held. */
export function useKeepView():
	| ((view: Pick<View, "row" | "parent">, kept: boolean, ctx: Context) => Promise<unknown>)
	| undefined {
	const marks = useHeld(MyMarks, {}, NO_READ);
	const set = marks.kind === "ready" ? marks.held.plain.set : undefined;
	return set && (({ row, parent }, kept, ctx) => set({ workspace: parent, row, mark: Tab.name, value: kept }, ctx));
}
