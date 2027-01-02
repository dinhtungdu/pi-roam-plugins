// What a coordinator's row in Coding's sidebar adds to Pi's own menu there: Goal and limit, its Coordinator's Settings.
// New thread is Pi's own New… on the row. The menu runs outside any component and knows the place alone, so a page hold
// finds its Coordinator and opens it, once the menu is gone (`afterMenu`).

import { idOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { EditSquareIcon, useLinks, useThings } from "@earendil-works/pi-roam/v1/web";
import type { CodingRailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useSyncExternalStore } from "react";
import { CoordinatedWorkspace, CoordinatorKind } from "./contract.ts";
import { afterMenu } from "./grow.tsx";
import { messages } from "./messages.ts";
import { coordinatorPlugin } from "./plugin.ts";

let asked: WorkspaceId | undefined;
const watchers = new Set<() => void>();
function ask(next: WorkspaceId | undefined): void {
	asked = next;
	for (const tell of watchers) tell();
}
const useAsked = () =>
	useSyncExternalStore(
		(tell) => {
			watchers.add(tell);
			return () => watchers.delete(tell);
		},
		() => asked,
	);

export const COORDINATOR_RAIL_ROW: CodingRailRow = {
	kind: CoordinatedWorkspace.name,
	actions: [
		{
			id: coordinatorPlugin.id("goal"),
			title: messages.message("goalAndLimit"),
			order: 72,
			icon: EditSquareIcon,
			run: async (row) => {
				if (row.kind === "workspace") afterMenu(() => ask(row.workspace));
			},
		},
	],
};

/** Opens the Settings of the Coordinator of the place asked about, once it is known. */
export function OpensGoal() {
	const place = useAsked();
	return place === undefined ? null : <Opens place={place} />;
}

const OWN = { kind: CoordinatorKind, from: "here" } as const;

function Opens({ place }: { readonly place: WorkspaceId }) {
	const links = useLinks();
	const things = useThings(place, OWN);
	const thing =
		things.kind === "ready"
			? things.rows.map((row) => idOf(CoordinatorKind, row)).find((id) => id !== undefined)
			: undefined;
	const done = things.kind !== "loading";
	useEffect(() => {
		if (!done) return;
		ask(undefined);
		if (thing !== undefined) links.open({ kind: "thing", workspace: place, thing }, { kind: "settings" });
	}, [done, thing, place, links]);
	return null;
}
