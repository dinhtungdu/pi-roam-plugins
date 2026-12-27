// The coordinators on Studio's Home (`at-home.ts`), each one row: at work with what its threads are at, else among what was
// last touched. A thread that asks something has a row of its own there, as any session that does.

import { useLinks } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { type HomeRow, homeRows } from "./at-home.ts";
import { CoordinatorApp } from "./contract.ts";
import { namesOf, useCoordinators, useWorking } from "./coordinators.ts";
import { coordinatorPlugin } from "./plugin.ts";
import { CoordinatorIcon } from "./sign.tsx";

function OnHome({ onRows }: { readonly onRows: (rows: readonly HomeRow[]) => void }) {
	const links = useLinks();
	const list = useCoordinators();
	const { working, loading } = useWorking(list.kind === "ready" ? list.rows : NONE);
	const rows = (list.kind === "ready" ? list.rows : NONE).map(({ workspace, name, activity }): HomeRow => {
		const at = namesOf(working.get(workspace) ?? NONE);
		return {
			id: workspace,
			name,
			Icon: CoordinatorIcon,
			href: links.href({ kind: "workspace", workspace }, { kind: "app", app: CoordinatorApp }),
			when: at === "" ? "last" : "now",
			at: activity?.touchedAt ?? 0,
			...(at === "" ? {} : { line: at }),
		};
	});
	// Told again only when something of it changed.
	const told = JSON.stringify(rows);
	const known = list.kind !== "loading" && !loading;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `told` is what `rows` say.
	useEffect(() => {
		if (known) onRows(rows);
	}, [onRows, known, told]);
	return null;
}

const NONE = [] as const;

export const ON_HOME = homeRows(coordinatorPlugin.name, OnHome);
