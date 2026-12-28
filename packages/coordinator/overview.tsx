// The threads, one list: what waits for the reader first, then what works, what is new, and the rest, those done with
// folded away. A row is a link to its thread: its session's sign, its name, where it stands in a sentence, a lock for a
// Private one, and when it was last active. What a thread asks the reader stands under its row, answered there.

import { Collapsible, IconButton } from "@earendil-works/elanor-react";
import type { RequestView, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type Access,
	ExpandMoreIcon,
	LockIcon,
	RestartAltIcon,
	TaskAltIcon,
	useAction,
	useLinks,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { reasonOf, TimeAgo, useFailureWords } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useRef } from "react";
import styles from "./app.module.css";
import { Card } from "./asked-in-chat.tsx";
import type { CoordinatorKind } from "./contract.ts";
import { Face } from "./face.tsx";
import { GROUPS, type Thread } from "./groups.ts";
import { HoldState } from "./hold-state.tsx";
import { messages } from "./messages.ts";
import { stepNow } from "./plan.ts";
import { ClosedThread, ResolvedOpen } from "./slots.ts";
import type { ThreadsHeld } from "./threads-held.ts";

/** The Coordinator as someone who marks threads resolved holds it. */
export type Resolve = Access<typeof CoordinatorKind.contract, "mark">;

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
	const [open, setOpen] = usePageSlot(ResolvedOpen, workspace);
	if (threads.kind !== "ready") return <HoldState hold={threads} />;
	if (threads.count === 0)
		return (
			<p className={styles.empty} data-coordinator-no-threads="">
				{t("noThreads")}
			</p>
		);
	const resolved = threads.groups.get("resolved")!;
	const row = (thread: Thread<RequestView>) => (
		<Row key={thread.session} resolve={resolve} thread={thread} workspace={workspace} />
	);
	return (
		<div className={styles.list} data-coordinator-overview="">
			{GROUPS.map((group) => {
				const rows = threads.groups.get(group)!;
				return group === "resolved" || rows.length === 0 ? null : (
					<section data-coordinator-group={group} key={group}>
						{rows.map(row)}
					</section>
				);
			})}
			{resolved.length === 0 ? null : (
				<Collapsible.Root
					data-coordinator-group="resolved"
					onOpenChange={(next: boolean) => setOpen(next)}
					open={open}
					render={<section />}
				>
					<h3 className={styles.heading}>
						<Collapsible.Trigger className={styles.fold} data-coordinator-fold="">
							{t("resolved")}
							<ExpandMoreIcon />
						</Collapsible.Trigger>
					</h3>
					<Collapsible.Panel>{resolved.map(row)}</Collapsible.Panel>
				</Collapsible.Root>
			)}
		</div>
	);
}

/** A thread's row, and what it asks the reader. */
function Row({
	thread,
	workspace,
	resolve,
}: {
	readonly thread: Thread<RequestView>;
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
				? "failed"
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
						<span className={styles.line} data-coordinator-state={state}>
							{words.join(" · ")}
						</span>
					)}
				</span>
				<TimeAgo at={thread.touchedAt} className={styles.time} />
			</a>
			{resolve === undefined ? null : <ResolveInRow resolve={resolve} thread={thread} />}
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
