// What stands beside the chat, or on a phone in its place: the threads (`overview.tsx`) and what was made
// (`context.tsx`), and what these open: a thread, a new one's start, a document or whatever else the address names, each
// under a head with its way back.

import { Tabs } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	CodeIcon,
	type Held,
	HostedView,
	KeepIcon,
	RestartAltIcon,
	type Target,
	TaskAltIcon,
	useLinks,
	useLocate,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { SessionFrame, StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { markOf, reasonOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { useRef } from "react";
import { AddHere } from "./add-here.tsx";
import styles from "./app.module.css";
import { ContextTab } from "./context.tsx";
import { AutomationKind, type CoordinatorKind, RESULT_KINDS } from "./contract.ts";
import { say } from "./done.tsx";
import { Face } from "./face.tsx";
import { type Act, Head } from "./head.tsx";
import { messages } from "./messages.ts";
import { Overview, type Resolve } from "./overview.tsx";
import { usePlaceActs } from "./place-acts.tsx";
import { type AppRoute, appRoute, CHAT, type Route, type Shown } from "./route.ts";
import { ClosedThread } from "./slots.ts";
import { useTabSwipe } from "./swipe.ts";
import type { ThreadsHeld } from "./threads-held.ts";
import { useKeepView, type View } from "./views.ts";

/** What the app reads of the Coordinator. */
export const COORDINATOR_READ = ["session", "threads"] as const;

/** The Coordinator as the app holds it. */
export type CoordinatorHeld = Held<typeof CoordinatorKind.contract, typeof COORDINATOR_READ>;

/** What the panel takes. */
export type PanelProps = {
	readonly workspace: WorkspaceId;
	readonly held: CoordinatorHeld;
	readonly threads: ThreadsHeld;
	readonly shown: Shown;
	readonly route: Route;
	/** What the reader keeps as tabs. */
	readonly views: readonly View[];
};

/** The panel (see the file's head). */
export function Panel(props: PanelProps) {
	const { t } = useMessages(messages);
	const { workspace, shown, route } = props;
	const links = useLinks();
	switch (shown.kind) {
		case "chat":
		case "threads":
		case "context":
			return <Lists {...props} />;
		case "new":
			return (
				<Opened name={t("newThread")} to={THREADS} workspace={workspace}>
					<div className={styles.start}>
						<StartComposer
							onStarted={(session) => links.replace({ kind: "workspace", workspace: session })}
							place={workspace}
						/>
					</div>
				</Opened>
			);
		case "thread":
			return <OpenedThread {...props} key={shown.session} session={shown.session} />;
		case "target":
			return viewAt(props) !== undefined ? (
				<Kept {...props} target={shown.target} />
			) : (
				<OpenedTarget target={shown.target} workspace={workspace}>
					<div className={styles.hosted}>
						<HostedView
							onPiece={(piece, how) => (how === "push" ? route.go(CHAT, piece) : route.replace(CHAT, piece))}
							piece={route.inner}
							target={shown.target}
						/>
					</div>
				</OpenedTarget>
			);
	}
}

const THREADS: AppRoute = { kind: "threads" };
const CONTEXT: AppRoute = { kind: "context" };

/** The two lists: on a desktop under tabs of their own, on a phone under the screen's. */
function Lists({ workspace, held, threads, shown, views }: PanelProps) {
	const narrow = useNarrowViewport();
	const context = shown.kind === "context";
	const list = context ? (
		<ContextTab workspace={workspace} />
	) : (
		<Overview resolve={held.can.mark} threads={threads} workspace={workspace} />
	);
	if (narrow) return <div className={styles.body}>{list}</div>;
	return (
		<>
			<Switch
				adds={{ session: held.data.session, views }}
				now={context ? "context" : "threads"}
				tabs={["threads", "context"]}
				waits={false}
				workspace={workspace}
			/>
			<div className={styles.body} data-studio-pane="scrolls">
				{list}
			</div>
		</>
	);
}

/** The view kept as a tab that `shown` is, if it is one. */
export const viewAt = ({ shown, views }: Pick<PanelProps, "shown" | "views">): View | undefined =>
	shown.kind === "target" && shown.target.kind === "thing"
		? views.find(({ row }) => shown.target.kind === "thing" && row === shown.target.thing)
		: undefined;

/** A view kept as a tab: whole under the tabs, on a phone under the screen's. */
function Kept({ workspace, held, views, shown, route, target }: PanelProps & { readonly target: Target }) {
	const narrow = useNarrowViewport();
	return (
		<>
			{narrow ? null : (
				<Switch
					adds={{ session: held.data.session, views }}
					now={viewAt({ shown, views })?.row ?? ""}
					tabs={["threads", "context"]}
					waits={false}
					workspace={workspace}
				/>
			)}
			<div className={styles.panel} data-coordinator-kept="" data-studio-pane="">
				<div className={styles.hosted}>
					<HostedView
						onPiece={(piece, how) => (how === "push" ? route.go(CHAT, piece) : route.replace(CHAT, piece))}
						piece={route.inner}
						target={target}
					/>
				</div>
			</div>
		</>
	);
}

/** One of the lists, or on a phone the chat. */
export type TabName = "chat" | "threads" | "context";

/**
 * One press from each to the others; `waits`: a thread waits for the reader, said on Threads. `adds`: the reader's views
 * after them, and +.
 */
export function Switch({
	tabs,
	now,
	waits,
	workspace,
	adds,
}: {
	readonly tabs: readonly TabName[];
	/** The one that shows: a list, or a view by its thing. */
	readonly now: string;
	readonly waits: boolean;
	readonly workspace: WorkspaceId;
	readonly adds?: { readonly session: SessionId | null; readonly views: readonly View[] };
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const open = (route: AppRoute) =>
		links.open({ kind: "workspace", workspace }, { kind: "piece", piece: appRoute.format(route) });
	return (
		<Tabs.Root className={styles.tabs} data-studio-tabs="" value={now}>
			<Tabs.List>
				{tabs.map((tab) => (
					<Tabs.Tab
						data-coordinator-tab={tab}
						key={tab}
						onClick={() => (tab === now ? undefined : open({ kind: tab }))}
						value={tab}
					>
						<span className={styles.said}>
							{t(tab)}
							{tab === "threads" && tab !== now && waits ? (
								<span aria-label={t("waits")} className={styles.waits} data-coordinator-waiting="" role="img" />
							) : null}
						</span>
					</Tabs.Tab>
				))}
				{adds?.views.map(({ row, parent, name }) => (
					<Tabs.Tab
						data-coordinator-view={row}
						key={row}
						onClick={() =>
							row === now ? undefined : links.open({ kind: "thing", workspace: parent, thing: row })
						}
						title={name}
						value={row}
					>
						<span className={styles.viewName}>{name}</span>
					</Tabs.Tab>
				))}
				<Tabs.Indicator />
			</Tabs.List>
			{adds === undefined ? null : (
				<AddHere
					now={adds.views.find(({ row }) => row === now)}
					session={adds.session}
					views={adds.views}
					workspace={workspace}
				/>
			)}
		</Tabs.Root>
	);
}

/** Up to a list, in place: the entry below is the list where it was opened from there, so Back never returns here. */
function useUpTo(workspace: WorkspaceId, to: AppRoute): () => void {
	const links = useLinks();
	return () => links.replace({ kind: "workspace", workspace }, { kind: "piece", piece: appRoute.format(to) });
}

/** What one of the lists opened, under its name. */
function Opened({
	workspace,
	to,
	name,
	acts = [],
	children,
}: {
	readonly workspace: WorkspaceId;
	readonly to: AppRoute;
	readonly name: string;
	readonly acts?: readonly Act[];
	readonly children: React.ReactNode;
}) {
	const { t } = useMessages(messages);
	const go = useUpTo(workspace, to);
	const page = useBackSwipe(go);
	return (
		<div className={styles.panel} ref={page}>
			<Head acts={[acts]} back={{ label: t("back"), go }} beside name={name} />
			<div className={styles.panel} data-studio-pane="">
				{children}
			</div>
		</div>
	);
}

function OpenedTarget({
	workspace,
	target,
	children,
}: {
	readonly workspace: WorkspaceId;
	readonly target: Target;
	readonly children: React.ReactNode;
}) {
	const { t } = useMessages(messages);
	const located = useLocate(target);
	const keep = useKeepView();
	const name =
		located.kind !== "ready"
			? ""
			: located.placement === "workspace"
				? (located.path.at(-1)?.name ?? "")
				: located.row.name;
	const kind = located.kind === "ready" && "row" in located && "kind" in located.row ? located.row.kind : undefined;
	const keeps =
		target.kind === "thing" && keep !== undefined && RESULT_KINDS.some((made) => made.name === kind)
			? [
					{
						id: "keep",
						label: t("keepView"),
						Icon: KeepIcon,
						kind: "run",
						run: (ctx) => keep({ row: target.thing, parent: target.workspace }, true, ctx),
					} satisfies Act,
				]
			: [];
	return (
		<Opened acts={keeps} name={name} to={kind === AutomationKind.name ? THREADS : CONTEXT} workspace={workspace}>
			{children}
		</Opened>
	);
}

const ROW = ["info", "activity"] as const;

/** A thread: its session as Coding shows it, under its name, behind which is what can be done with it. */
function OpenedThread({ workspace, held, session }: PanelProps & { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [, setClosed] = usePageSlot(ClosedThread, workspace);
	const go = useUpTo(workspace, THREADS);
	const hold = useWorkspace(session, ROW);
	const row = hold.kind === "ready" ? hold.held.data : undefined;
	const status = row === undefined ? undefined : { ...row.activity, marks: NO_MARKS };
	const back = () => {
		setClosed(session);
		go();
	};
	const { acts, dialog } = usePlaceActs(session, back);
	const page = useBackSwipe(back);
	const mark = held.can.mark;
	const resolved = held.data.threads.rows.some((note) => note.session === session && note.resolved);
	const inCoding: Act = {
		id: "coding",
		label: t("openInCoding"),
		Icon: CodeIcon,
		kind: "open",
		open: () => links.open({ kind: "workspace", workspace: session }, { kind: "app", app: CodingApp }),
	};
	return (
		<div className={styles.frame} data-coordinator-thread={session} ref={page}>
			<Head
				acts={[
					mark === undefined ? [] : [resolving(mark, session, resolved, t(resolved ? "reopen" : "resolve"))],
					[inCoding, ...acts],
				]}
				back={{ label: t("closeThread"), go: back }}
				beside
				data={{ "data-coordinator-resolved": resolved ? "yes" : "no" }}
				mark={
					status === undefined ? null : (
						<Face reason={reasonOf(status)} session={session} size={16} status={markOf(status)} />
					)
				}
				name={row?.info.name ?? ""}
			/>
			<div className={styles.framed} data-studio-pane="">
				<SessionFrame session={session} />
			</div>
			{dialog}
		</div>
	);
}

/**
 * On a phone, a swipe right goes back, as the back button does; in a thread only from its chat, the first of its tabs
 * (Pi's strip), as a swipe on a later one goes to the tab before.
 */
function useBackSwipe(back: () => void) {
	const narrow = useNarrowViewport();
	const page = useRef<HTMLDivElement>(null);
	const inChat = () => {
		const tab = page.current?.querySelector("[data-coding-strip-body]:not([hidden])");
		return tab == null || tab.getAttribute("data-coding-strip-body") === "transcript";
	};
	useTabSwipe({
		on: narrow,
		page: () => page.current,
		has: (by) => by === -1,
		go: back,
		leaves: (by) => by === 1 || !inChat(),
	});
	return page;
}

/** Shown, it is read. */
const NO_MARKS = {};

/** Resolve or Reopen, with the way back: the thread stays open, where nothing else would say it. */
function resolving(mark: Resolve, thread: SessionId, resolved: boolean, label: string): Act {
	const set = (to: boolean) => (ctx: Parameters<Resolve["setResolved"]>[1]) =>
		mark.setResolved({ thread, resolved: to }, ctx);
	return {
		id: "resolve",
		label,
		Icon: resolved ? RestartAltIcon : TaskAltIcon,
		kind: "run",
		run: async (ctx) => {
			await set(!resolved)(ctx);
			say({ done: { said: messages.message(resolved ? "reopened" : "resolved"), useUndo: () => set(resolved) } });
		},
	};
}
