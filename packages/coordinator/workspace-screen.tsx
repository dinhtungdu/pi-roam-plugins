// A coordinator for someone in its place: its name, the chat, and beside it on a desktop the panel (`panel.tsx`): the
// threads, what they made, or what the address names. On a phone Chat, Threads and Context are one press apart, and what
// one opens has the screen; the chat stays as it was meanwhile. The Settings face of the place or of a thing in it shows
// in the app too, under its way back.

import { Heading } from "@earendil-works/elanor-react";
import { idOf, type RequestView, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { SessionView } from "@earendil-works/pi-roam/v1/transcript";
import {
	AddIcon,
	EditSquareIcon,
	HostedView,
	homePath,
	NotAvailable,
	navigate,
	Settings,
	SettingsIcon,
	type Target,
	useLinks,
	useMessages,
	useNarrowViewport,
	useThing,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { PaneShown } from "@earendil-works/pi-roam/v1/web/layout";
import { useMemo, useRef } from "react";
import styles from "./app.module.css";
import { type ChatAsk, ChatAsks } from "./asked-in-chat.tsx";
import { CoordinatorApp, type CoordinatorId, CoordinatorKind } from "./contract.ts";
import type { Thread } from "./groups.ts";
import { type Act, Head } from "./head.tsx";
import { HoldState } from "./hold-state.tsx";
import { useMayMakeIn } from "./makes.ts";
import { messages } from "./messages.ts";
import { COORDINATOR_READ, type CoordinatorHeld, Panel, Switch, viewAt } from "./panel.tsx";
import { usePlaceActs } from "./place-acts.tsx";
import { appRoute, CHAT, type Focus, type Route, type Shown, shownAt } from "./route.ts";
import { useTabSwipe } from "./swipe.ts";
import { type ThreadsHeld, useThreads } from "./threads-held.ts";
import { useViews } from "./views.ts";

/** What the screen takes: the workspace, what its address names (`focus`, `target`) and the app's piece. */
export type WorkspaceScreenProps = {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly focus: Focus;
	readonly target: Target | null;
	readonly route: Route;
};

/** The screen (see the file's head). */
export function WorkspaceScreen(props: WorkspaceScreenProps) {
	const { workspace, route, target } = props;
	const things = useThings(workspace, OWN);
	const coordinator =
		things.kind === "ready"
			? things.rows.map((row) => idOf(CoordinatorKind, row)).find((id) => id !== undefined)
			: undefined;
	const hold = useThing(CoordinatorKind, workspace, coordinator, COORDINATOR_READ);
	if (route.value.kind === "settings")
		return (
			<SettingsScreen name={props.name} target={target ?? { kind: "workspace", workspace }} workspace={workspace} />
		);
	if (things.kind !== "ready") return <HoldState hold={things} />;
	if (coordinator === undefined) return null;
	if (hold.kind !== "ready") return <HoldState hold={hold} />;
	return <Ready {...props} coordinator={coordinator} held={hold.held} />;
}

/** Its own: a coordinated workspace may stand in another, whose Coordinator comes down to it. */
const OWN = { kind: CoordinatorKind, from: "here" } as const;

const ONLY_CHAT = ["chat"] as const;
const PHONE_TABS = ["chat", "threads", "context"] as const;

/** The screen once its Coordinator is held. */
function Ready({
	workspace,
	name,
	focus,
	route,
	held,
	coordinator,
}: WorkspaceScreenProps & { readonly held: CoordinatorHeld; readonly coordinator: CoordinatorId }) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const own = held.data.session;
	const shown = useMemo(() => shownAt(route.value, focus, own), [route.value, focus, own]);
	const threads = useThreads(workspace, held);
	const views = useViews(workspace);
	const { acts, dialog } = useActs(workspace, coordinator, held);
	const links = useLinks();
	const tab = PHONE_TABS.find((each) => each === shown.kind) ?? viewAt({ shown, views })?.row;
	// A swipe goes to the tab beside, as a press on it does; right on Chat, back to the list, as the back button does.
	const pages = useRef<HTMLDivElement>(null);
	const order = [...PHONE_TABS, ...views.map(({ row }) => row)];
	const beside = (by: 1 | -1) => (tab === undefined ? -1 : order.indexOf(tab) + by);
	const toList = () => navigate(homePath([], CoordinatorApp));
	useTabSwipe({
		on: narrow && tab !== undefined,
		page: () => pages.current,
		tabs: () => [
			...(pages.current?.parentElement?.querySelectorAll<HTMLElement>(
				"[data-coordinator-tab], [data-coordinator-view]",
			) ?? []),
		],
		has: (by) => order[beside(by)] !== undefined || beside(by) === -1,
		go: (by) => {
			if (beside(by) === -1) return toList();
			const list = PHONE_TABS[beside(by)];
			const view = views[beside(by) - PHONE_TABS.length];
			if (list !== undefined)
				links.open({ kind: "workspace", workspace }, { kind: "piece", piece: appRoute.format({ kind: list }) });
			else if (view !== undefined) links.open({ kind: "thing", workspace: view.parent, thing: view.row });
		},
	});
	const head = (
		<Head acts={acts} back={{ label: t("all"), go: toList }} data={{ "data-coordinator-title": "" }} name={name} />
	);
	const panel = (
		<Panel held={held} route={route} shown={shown} threads={threads} views={views} workspace={workspace} />
	);
	// Nothing said yet, by anyone: what this place is for.
	const fresh = threads.kind === "ready" && threads.fresh;
	const ask = askOf(threads, shown, narrow);
	const chat = (
		<ChatAsks.Provider value={ask}>
			{fresh ? <FirstWords /> : null}
			<Chat held={held} route={route} />
		</ChatAsks.Provider>
	);
	if (!narrow)
		return (
			<div className={styles.screen} data-coordinator-screen={workspace}>
				{head}
				<div className={styles.columns} data-studio-panes="">
					<div className={styles.main}>
						<Switch now="chat" tabs={ONLY_CHAT} waits={false} workspace={workspace} />
						<div className={styles.chat} data-studio-pane="">
							{chat}
						</div>
					</div>
					<div className={styles.side}>{panel}</div>
				</div>
				{dialog}
			</div>
		);
	return (
		<div className={styles.screen} data-coordinator-screen={workspace}>
			{tab === undefined ? null : (
				<>
					{head}
					<Switch
						adds={{ session: own, views }}
						now={tab}
						tabs={PHONE_TABS}
						waits={waitsAt(threads)}
						workspace={workspace}
					/>
				</>
			)}
			<div className={styles.pages} ref={pages}>
				{/* It keeps its place and what is written in it. */}
				<div className={styles.chat} hidden={tab !== "chat"}>
					<PaneShown value={tab === "chat"}>{chat}</PaneShown>
				</div>
				{tab === "chat" ? null : panel}
			</div>
			{dialog}
		</div>
	);
}

/** What an empty chat says. */
function FirstWords() {
	const { t } = useMessages(messages);
	return (
		<div className={styles.first} data-coordinator-first="">
			<Heading level={2} size={2}>
				{t("firstWords")}
			</Heading>
			<p className={styles.none}>{t("firstHint")}</p>
		</div>
	);
}

/** Whether a thread asks the reader something, or failed. */
const waitsAt = (threads: ThreadsHeld) =>
	threads.kind === "ready" && (["waiting", "failed"] as const).some((group) => threads.groups.get(group)!.length > 0);

/** What the chat asks: the question that waits longest, unless it stands beside the chat already. */
function askOf(threads: ThreadsHeld, shown: Shown, narrow: boolean): ChatAsk | undefined {
	if (threads.kind !== "ready" || (!narrow && (shown.kind === "chat" || shown.kind === "threads"))) return undefined;
	const asked = threads.groups
		.get("waiting")!
		.filter(({ session }) => shown.kind !== "thread" || shown.session !== session)
		.flatMap((thread: Thread<RequestView>) => thread.requests.map((request) => ({ request, thread })));
	return asked.sort((a, b) => a.request.raisedAt - b.request.raisedAt)[0];
}

/** What can be done with the coordinator, behind its name. */
function useActs(workspace: WorkspaceId, coordinator: CoordinatorId, held: CoordinatorHeld) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const starts = useMayMakeIn(workspace, SessionWorkspace);
	const { acts, dialog } = usePlaceActs(workspace, () => navigate(homePath([], CoordinatorApp)));
	const place = { kind: "workspace", workspace } as const;
	const start: Act = {
		id: "new",
		label: t("newThread"),
		Icon: AddIcon,
		kind: "open",
		open: () => links.open(place, { kind: "piece", piece: appRoute.format({ kind: "new" }) }),
	};
	const goal: Act = {
		id: "goal",
		label: t("goalAndLimit"),
		Icon: EditSquareIcon,
		kind: "open",
		open: () => links.open({ kind: "thing", workspace, thing: coordinator }, { kind: "settings" }),
	};
	const settings: Act = {
		id: "settings",
		label: t("settings"),
		Icon: SettingsIcon,
		kind: "open",
		open: () => links.open(place, { kind: "settings" }),
	};
	const own = [...(starts ? [start] : []), ...(held.can.configure === undefined ? [] : [goal]), settings];
	return { acts: [own, acts], dialog };
}

/** The chat with the coordinator: its session's own view, without a session's header and side views. */
function Chat({ held, route }: { readonly held: CoordinatorHeld; readonly route: Route }) {
	const { t } = useMessages(messages);
	const { session } = held.data;
	const chat = route.value.kind === "chat";
	if (session === null) return <p className={styles.words}>{t("preparing")}</p>;
	return (
		<HostedView
			onPiece={(piece, how) => {
				// Its view keeps no piece of its own; one it moved to is the chat's, never the panel's.
				if (chat && how === "push") route.go(CHAT, piece);
			}}
			piece={chat ? route.inner : NO_PIECE}
			target={{ kind: "workspace", workspace: session }}
			view={SessionView}
		/>
	);
}

const NO_PIECE: readonly string[] = [];

/** The Settings face of `target`, under its way back to the workspace, named by it. */
function SettingsScreen({
	workspace,
	name,
	target,
}: {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly target: Target;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	if (target.kind !== "workspace" && target.kind !== "thing") return <NotAvailable />;
	const go = () => links.replace({ kind: "workspace", workspace }, { kind: "piece", piece: appRoute.format(CHAT) });
	return (
		<div className={styles.screen} data-coordinator-settings-screen="">
			<Head back={{ label: t("back"), go }} name={name} />
			<div className={styles.settings}>
				<Settings target={target} />
			</div>
		</div>
	);
}
