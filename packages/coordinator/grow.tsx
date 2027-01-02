// "Make it a project" in a session's menu: a coordinator beside it, named after it, that takes it in as its first
// thread and starts from it (`grow.ts`). Then the coordinator opens.

import { Button } from "@earendil-works/elanor-react";
import { type Context, type Static, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ConfirmSheet,
	ErrorLine,
	type RequestFormProps,
	useAction,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { RailAction } from "@earendil-works/pi-roam/v1/web/coding";
import { useSyncExternalStore } from "react";
import styles from "./app.module.css";
import { CoordinatedWorkspace, type GrowRequest } from "./contract.ts";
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
	run: async (row, _ctx, links) => {
		const parent = row.kind === "workspace" ? row.path.at(-2) : undefined;
		if (row.kind !== "workspace" || parent === undefined) return;
		// The session itself, which on a phone closes the drawer the sheet would open behind.
		links.open({ kind: "workspace", workspace: row.workspace });
		afterMenu(() => ask({ session: row.workspace, parent, name: row.name }));
	},
};

/**
 * Runs `open` once the menu is gone: on a phone it is a sheet that goes Back as it closes, which would close a sheet
 * opened before it. Its Back, or soon after where there is none (a desktop's menu).
 */
export function afterMenu(open: () => void): void {
	let done = false;
	const go = () => {
		if (done) return;
		done = true;
		window.removeEventListener("popstate", back);
		requestAnimationFrame(open);
	};
	const back = () => setTimeout(go, 0);
	window.addEventListener("popstate", back);
	setTimeout(go, 400);
}

const NO_READ = [] as const;

/** The question, while one is asked. */
export function GrowSheet() {
	const shown = useAsked();
	return shown === undefined ? null : <Sheet asked={shown} />;
}

/** Makes a project of `session` named `name` below `parent`, as the reader; `undefined` while they may not. */
function useMakeProject(parent: WorkspaceId) {
	const hold = useWorkspace(parent, NO_READ);
	const make = hold.kind === "ready" ? hold.held.can.make : undefined;
	if (make === undefined) return undefined;
	const run = async (session: WorkspaceId, name: string, ctx: Context) => {
		const input = { from: sessionOf(session) };
		return (await make.makeWorkspace({ kind: CoordinatedWorkspace.name, name, input }, ctx)).workspace;
	};
	return { owner: make, run };
}

function Sheet({ asked: { session, parent, name } }: { readonly asked: Asked }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const make = useMakeProject(parent);
	return (
		<ConfirmSheet
			act={t("growAct")}
			danger={false}
			data={{ "data-coordinator-grow": "" }}
			onClose={() => ask(undefined)}
			onConfirm={async (ctx) => {
				if (make === undefined) throw new Error(t("growMayNot"));
				links.open({ kind: "workspace", workspace: await make.run(session, name, ctx) });
			}}
			text={t("growText", name)}
			title={t("growTitle")}
		/>
	);
}

type GrowInput = Static<typeof GrowRequest.input>;
type GrowAnswer = Static<typeof GrowRequest.answer>;

/** An agent's ask on its card and in the Inbox: Make makes it as the reader, as the menu's sheet does. */
export function GrowCard({
	input,
	canAnswer,
	pending,
	status,
	answer,
	decline,
}: RequestFormProps<GrowInput, GrowAnswer>) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const make = useMakeProject(input.parent);
	const action = useAction(make?.owner);
	const open = status === "open" && canAnswer;
	return (
		<div className={styles.make} data-coordinator-grow-card="">
			<p>{t("growText", input.name)}</p>
			<ErrorLine text={action.error} />
			{open ? (
				<div className={styles.growActs}>
					<Button hierarchy="secondary" disabled={pending} onClick={() => void decline()}>
						{t("growNotNow")}
					</Button>
					<Button
						data-coordinator-grow-make=""
						disabled={make === undefined || pending}
						hierarchy="primary"
						pending={action.pending}
						onClick={() =>
							void action.run(async (ctx) => {
								if (make === undefined) throw new Error(t("growMayNot"));
								const workspace = await make.run(input.session, input.name, ctx);
								await answer({ workspace }, ctx);
								links.open({ kind: "workspace", workspace });
							})
						}
					>
						{t("growAct")}
					</Button>
				</div>
			) : null}
		</div>
	);
}
