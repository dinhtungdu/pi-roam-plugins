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
import styles from "./app.module.css";
import { ContextTab } from "./context.tsx";
import type { CoordinatorKind } from "./contract.ts";
import { say } from "./done.tsx";
import { Face } from "./face.tsx";
import { type Act, Head } from "./head.tsx";
import { messages } from "./messages.ts";
import { Overview, type Resolve } from "./overview.tsx";
import { usePlaceActs } from "./place-acts.tsx";
import { type AppRoute, appRoute, CHAT, type Route, type Shown } from "./route.ts";
import { ClosedThread } from "./slots.ts";
import type { ThreadsHeld } from "./threads-held.ts";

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
			return (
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
function Lists({ workspace, held, threads, shown }: PanelProps) {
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

/** One of the lists, or on a phone the chat. */
export type TabName = "chat" | "threads" | "context";

/** One press from each to the others; `waits`: a thread waits for the reader, said on Threads. */
export function Switch({
	tabs,
	now,
	waits,
	workspace,
}: {
	readonly tabs: readonly TabName[];
	readonly now: TabName;
	readonly waits: boolean;
	readonly workspace: WorkspaceId;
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
				<Tabs.Indicator />
			</Tabs.List>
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
	children,
}: {
	readonly workspace: WorkspaceId;
	readonly to: AppRoute;
	readonly name: string;
	readonly children: React.ReactNode;
}) {
	const { t } = useMessages(messages);
	const go = useUpTo(workspace, to);
	return (
		<div className={styles.panel}>
			<Head back={{ label: t("back"), go }} beside name={name} />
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
	const located = useLocate(target);
	const name =
		located.kind !== "ready"
			? ""
			: located.placement === "workspace"
				? (located.path.at(-1)?.name ?? "")
				: located.row.name;
	return (
		<Opened name={name} to={CONTEXT} workspace={workspace}>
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
		<div className={styles.frame} data-coordinator-thread={session}>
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
