// The threads by what they need from the reader, each group under a heading with its number that folds it: what waits for
// them, what is new to them, what failed, what works, and the rest, those done with folded away. Over them what was made
// (`artifacts.tsx`), and a search once there are many. A row is a link to its thread: its session's sign, its name, where
// it stands in a sentence, a lock for a Private one, and when it was last active; what the thread asks stands under it,
// answered there, and what came of it (`thread-made.tsx`). The layout follows the Threads panel of
// https://github.com/benvinegar/pi-roam-projects (MIT, © Ben Vinegar).

import { IconButton } from "@earendil-works/elanor-react";
import {
	matchesWords,
	type RequestView,
	type SelectionRow,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	type Access,
	LockIcon,
	RestartAltIcon,
	SearchField,
	TaskAltIcon,
	useAction,
	useLinks,
	useMessages,
	usePageSlot,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { reasonOf, TimeAgo, useFailureWords } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./app.module.css";
import { Artifacts } from "./artifacts.tsx";
import { Card } from "./asked-in-chat.tsx";
import { type CoordinatorKind, Results, ScheduledTasks } from "./contract.ts";
import { Face } from "./face.tsx";
import { Folding } from "./folding.tsx";
import { GROUPS, type Group, type Thread } from "./groups.ts";
import { HoldState } from "./hold-state.tsx";
import { messages } from "./messages.ts";
import { stepNow } from "./plan.ts";
import { Scheduled, stillToRun } from "./scheduled.tsx";
import { ClosedThread } from "./slots.ts";
import { ThreadMade } from "./thread-made.tsx";
import type { ThreadsHeld } from "./threads-held.ts";

/** The Coordinator as someone who marks threads resolved holds it. */
export type Resolve = Access<typeof CoordinatorKind.contract, "mark">;

/** From how many threads on a search is worth its room. */
const SEARCH_FROM = 5;

const TITLES = {
	waiting: "groupWaiting",
	unread: "groupUnread",
	failed: "groupFailed",
	working: "groupWorking",
	idle: "groupIdle",
	resolved: "groupResolved",
} as const satisfies Record<Group, string>;

/** What stands after the scheduled tasks: nothing goes on there. */
const AFTER: ReadonlySet<Group> = new Set(["idle", "resolved"]);

const NONE: readonly SelectionRow<ThingId>[] = [];

/** The list of `workspace`'s `threads` (see the file's head). */
export function Overview({
	threads,
	workspace,
	resolve,
}: {
	readonly threads: ThreadsHeld;
	readonly workspace: WorkspaceId;
	/** What a reader who may resolve does it with. */
	readonly resolve: Resolve | undefined;
}) {
	const { t } = useMessages(messages);
	const [query, setQuery] = useState("");
	const results = useSelection(Results, { workspace });
	const scheduled = useSelection(ScheduledTasks, { workspace });
	// Cast: the kind is a thing's, named without its token.
	const tasks = useMemo(
		() => (scheduled.kind === "ready" ? stillToRun(scheduled.rows as readonly SelectionRow<ThingId>[]) : NONE),
		[scheduled],
	);
	const made = results.kind === "ready" ? results.rows : NONE;
	const byThread = useMemo(() => Map.groupBy(made, ({ parent }) => parent), [made]);
	if (threads.kind !== "ready") return <HoldState hold={threads} />;
	// Together: what was made stands over the threads, and would push them down as it came.
	if (results.kind === "loading" || scheduled.kind === "loading") return null;
	if (threads.count === 0 && made.length === 0 && tasks.length === 0)
		return (
			<p className={styles.empty} data-coordinator-no-threads="">
				{t("noThreads")}
			</p>
		);
	const searches = threads.count >= SEARCH_FROM;
	const searching = searches && query.trim() !== "";
	const found = ({ session, name, line }: Thread) =>
		!searching ||
		matchesWords([name, line, ...(byThread.get(session) ?? NONE).map((row) => row.name)].join(" "), query);
	const names = new Map([...threads.groups.values()].flat().map(({ session, name }) => [session as string, name]));
	const due = searching ? tasks.filter(({ name }) => matchesWords(name, query)) : tasks;
	const groups = GROUPS.map((group) => ({ group, rows: threads.groups.get(group)!.filter(found) })).filter(
		({ rows }) => rows.length > 0,
	);
	const drawn = ({ group, rows }: (typeof groups)[number]) => (
		<Folding id={group} key={group} open={searching} title={t(TITLES[group], rows.length)} workspace={workspace}>
			{rows.map((thread) => (
				<Row
					key={thread.session}
					made={byThread.get(thread.session) ?? NONE}
					resolve={resolve}
					thread={thread}
					workspace={workspace}
				/>
			))}
		</Folding>
	);
	return (
		<div className={styles.list} data-coordinator-overview="">
			{searches ? (
				<div className={styles.search}>
					<SearchField
						autoFocus={false}
						data={{ "data-coordinator-search": "" }}
						onChange={setQuery}
						placeholder={t("searchThreads")}
						value={query}
					/>
				</div>
			) : null}
			{searching || made.length === 0 ? null : (
				<Folding id="artifacts" title={t("artifacts")} workspace={workspace}>
					<Artifacts rows={made} />
				</Folding>
			)}
			{groups.filter(({ group }) => !AFTER.has(group)).map(drawn)}
			{due.length === 0 ? null : (
				<Folding id="scheduled" open={searching} title={t("groupScheduled", due.length)} workspace={workspace}>
					<Scheduled rows={due} whose={({ parent }) => names.get(parent)} />
				</Folding>
			)}
			{groups.filter(({ group }) => AFTER.has(group)).map(drawn)}
			{searching && groups.length === 0 && due.length === 0 ? <p className={styles.none}>{t("noneFound")}</p> : null}
		</div>
	);
}

/** A thread's row, and what it asks the reader. */
function Row({
	thread,
	made,
	workspace,
	resolve,
}: {
	readonly thread: Thread<RequestView>;
	/** What it made for people, the newest first. */
	readonly made: readonly SelectionRow<ThingId>[];
	readonly workspace: WorkspaceId;
	readonly resolve: Resolve | undefined;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const link = useRef<HTMLAnchorElement>(null);
	// Back from this thread by its own way: the focus returns to where it was opened.
	const [closed, setClosed] = usePageSlot(ClosedThread, workspace);
	useEffect(() => {
		if (closed !== thread.session) return;
		link.current?.focus();
		setClosed(undefined);
	}, [closed, thread.session, setClosed]);
	const asks = thread.requests.length > 0;
	// Its card says it, or a question someone else is to answer, how its last run failed, or a person's Stop, of which its
	// sign says nothing. The summary is an open map, so its run is compared as a value.
	const state = asks
		? undefined
		: thread.asking
			? "waitsForAnswer"
			: thread.mark === "failed"
				? // Its group's heading says it, but for one done with.
					thread.resolved
					? "failed"
					: undefined
				: thread.status.summary?.run === "stopped"
					? "stopped"
					: undefined;
	// Why it failed, in Pi's words, or what the reader can do about it. The error itself is in the thread and its report.
	const reason = reasonOf(thread.status);
	const why = useFailureWords(reason === undefined ? undefined : { reason });
	const again = resolve !== undefined && (reason === "model_error" || why === undefined);
	// At work, the step it is at says more than its line.
	const step = thread.mark === "working" ? stepNow(thread.plan) : undefined;
	const stands = step === undefined ? thread.line : `${t("stepOf", step.at, step.of)} · ${step.step}`;
	const line = thread.mark !== "failed" ? stands : again ? t("tryAgain") : (why ?? "");
	const words = [state === undefined ? "" : t(state), asks ? "" : line].filter((each) => each !== "");
	return (
		<div className={styles.thread} data-coordinator-thread-row={thread.session}>
			<a className={styles.row} href={links.href({ kind: "workspace", workspace: thread.session })} ref={link}>
				<Face asks={asks} reason={reasonOf(thread.status)} session={thread.session} status={thread.mark} />
				<span className={styles.about}>
					<span className={styles.nameLine}>
						<span className={styles.called}>{thread.name}</span>
						{thread.private ? (
							<span
								aria-label={t("privateThread")}
								className={styles.lock}
								role="img"
								title={t("privateThread")}
							>
								<LockIcon />
							</span>
						) : null}
					</span>
					{words.length === 0 ? null : (
						<span className={styles.stands} data-coordinator-state={state}>
							{words.join(" · ")}
						</span>
					)}
				</span>
				<TimeAgo at={thread.touchedAt} className={styles.time} />
			</a>
			{resolve === undefined ? null : <ResolveInRow resolve={resolve} thread={thread} />}
			<ThreadMade made={made} pictures={thread.pictures} session={thread.session} />
			{thread.requests.map((request) => (
				<Card key={request.request} request={request} />
			))}
		</div>
	);
}

/** Resolve or Reopen at a row's end, for a pointer or the keyboard; on a touch screen the thread's name has it. */
function ResolveInRow({ thread, resolve }: { readonly thread: Thread; readonly resolve: Resolve }) {
	const { t } = useMessages(messages);
	const action = useAction(resolve);
	const { session, resolved } = thread;
	return (
		<IconButton
			aria-label={`${t(resolved ? "reopen" : "resolve")}: ${thread.name}`}
			className={styles.rowAct}
			data-coordinator-row-resolve={session}
			density="compact"
			disabled={action.pending}
			hierarchy="tertiary"
			onClick={() => action.run((ctx) => resolve.setResolved({ thread: session, resolved: !resolved }, ctx))}
			title={action.error ?? t(resolved ? "reopen" : "resolve")}
		>
			{resolved ? <RestartAltIcon /> : <TaskAltIcon />}
		</IconButton>
	);
}
