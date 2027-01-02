// "Make it a coordinator" in a session's menu: a coordinator beside it, named after it, that takes it in as its first
// thread and starts from it (`grow.ts`). Then the coordinator opens.

import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ConfirmSheet, useLinks, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { RailAction } from "@earendil-works/pi-roam/v1/web/coding";
import { useSyncExternalStore } from "react";
import { CoordinatedWorkspace } from "./contract.ts";
import { messages } from "./messages.ts";
import { coordinatorPlugin } from "./plugin.ts";
import { CoordinatorIcon } from "./sign.tsx";

type Asked = { readonly session: WorkspaceId; readonly parent: WorkspaceId; readonly name: string };

/** The session asked about: the menu runs outside of any component. */
let asked: Asked | undefined;
const watchers = new Set<() => void>();
function ask(next: Asked | undefined): void {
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

export const Grow: RailAction = {
	id: coordinatorPlugin.id("grow"),
	title: messages.message("grow"),
	order: 75,
	icon: CoordinatorIcon,
	appliesTo: (row) => row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name && row.path.length > 2,
	run: async (row) => {
		const parent = row.kind === "workspace" ? row.path.at(-2) : undefined;
		if (row.kind === "workspace" && parent !== undefined) ask({ session: row.workspace, parent, name: row.name });
	},
};

const NO_READ = [] as const;

/** The question, while one is asked. */
export function GrowSheet() {
	const shown = useAsked();
	return shown === undefined ? null : <Sheet asked={shown} />;
}

function Sheet({ asked: { session, parent, name } }: { readonly asked: Asked }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useWorkspace(parent, NO_READ);
	const make = hold.kind === "ready" ? hold.held.can.make : undefined;
	return (
		<ConfirmSheet
			act={t("growAct")}
			danger={false}
			data={{ "data-coordinator-grow": "" }}
			onClose={() => ask(undefined)}
			onConfirm={async (ctx) => {
				if (make === undefined) throw new Error(t("growMayNot"));
				const input = { from: sessionOf(session) };
				const made = await make.makeWorkspace({ kind: CoordinatedWorkspace.name, name, input }, ctx);
				links.open({ kind: "workspace", workspace: made.workspace });
			}}
			text={t("growText", name)}
			title={t("growTitle")}
		/>
	);
}
