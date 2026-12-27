// A worktree's sheet: how it stands, and the one thing to do next with it.
import { Button } from "@earendil-works/elanor-react";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	BuildIcon,
	CallSplitIcon,
	CheckIcon,
	ConfirmSheet,
	DeleteIcon,
	DownloadIcon,
	EditIcon,
	ErrorIcon,
	ErrorLine,
	ForumIcon,
	type Held,
	HistoryIcon,
	RowList,
	RowNote,
	RowSheet,
	useAction,
	useHeld,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type ReactNode, useRef, useState } from "react";
import type { LandAnswer, Look, Now, Worktree } from "./contract.ts";
import { type Goes, GoesRow, GoesSheet } from "./goes.tsx";
import { messages } from "./messages.ts";
import { stirred } from "./pill.ts";
import { failedOf, PullRow, type Step, stepsOf, usePull, useStepName, waits, writtenOf } from "./pull.tsx";
import styles from "./sheet.module.css";
import { useSettings } from "./use-settings.ts";

type Tree = Held<typeof Worktree, readonly []>["plain"];

/** The way into a worktree, for a session that has none. */
export function MoveSheet({
	tree,
	problem,
	onClose,
}: {
	readonly tree: Tree;
	readonly problem: string;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(tree);
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "move" }}
			Icon={CallSplitIcon}
			line={undefined}
			onClose={onClose}
			title={t("moveTitle")}
		>
			{({ close }) => (
				<div className={styles.body}>
					{problem === "" ? null : <RowNote>{t("problem", problem)}</RowNote>}
					<RowNote>{t("moveText")}</RowNote>
					<ErrorLine text={action.error} />
					<Next
						data={{ "data-tung-worktree-begin": "" }}
						onPress={async () => {
							const done = await action.run((ctx) => tree.begin({}, ctx));
							if (done.kind === "done") close();
						}}
						pending={action.pending}
					>
						{t("moveAct")}
					</Next>
				</div>
			)}
		</RowSheet>
	);
}

/** The one thing to do next. */
function Next({
	children,
	data,
	pending,
	onPress,
}: {
	readonly children: ReactNode;
	readonly data: Readonly<Record<`data-${string}`, string>>;
	readonly pending: boolean;
	readonly onPress: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<Button {...data} className={styles.next} data-studio-ends="" onClick={onPress} pending={pending}>
			{pending ? t("landing") : children}
		</Button>
	);
}

const NO_READ = [] as const;

/** One thing of how the copy stands. */
type Line = { readonly Icon: ComponentType; readonly says: string; readonly waits?: boolean };

const STEP_ICONS: Readonly<Record<Step, ComponentType>> = {
	open: ArrowUpwardIcon,
	more: ArrowUpwardIcon,
	update: DownloadIcon,
	resolve: CallSplitIcon,
	checks: BuildIcon,
	comments: ForumIcon,
	merge: CallSplitIcon,
};

type Conflict = Extract<LandAnswer, { readonly kind: "conflict" }>;

export function TreeSheet({
	tree,
	now,
	look,
	why,
	again,
	session,
	conversation,
	onClose,
}: {
	readonly tree: Tree;
	readonly now: Now;
	/** How it stood when last looked at. */
	readonly look: Look | undefined;
	/** Why it couldn't be looked at. */
	readonly why: string | undefined;
	readonly again: () => Promise<void>;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const action = useAction(tree);
	const feed = useHeld(AgentConversation, { session, conversation }, NO_READ);
	const send = feed.kind === "ready" ? feed.held.can.send : undefined;
	const [said, setSaid] = useState("");
	const [conflict, setConflict] = useState<Conflict>();
	const [step, setStep] = useState<"tree" | "goes" | "leave">("tree");
	/** What its sheet asked for: it opens once that has gone, never over it. */
	const asks = useRef<"goes" | "leave">(undefined);
	const { base } = now;
	const pulls = look?.pulls === true;
	const hub = usePull(tree, pulls);
	const pull = hub.seen?.pull ?? null;
	const nameOf = useStepName(pull, base);
	const lacks = hub.seen?.lacks ?? "";
	const chosen = useSettings(look?.place ?? session);
	/** Where work goes, for whoever may choose it: in the session's place, once that is known. */
	const goes: Goes | undefined =
		look === undefined || look.place === null || !(look.shared || pulls) || chosen?.change === undefined
			? undefined
			: { ...chosen, change: chosen.change };
	/** The commits that are here and nowhere else, as far as is known. */
	const own = pull === null || pull.state === "closed" ? (look?.ahead ?? 0) : (hub.seen?.unsent ?? 0);
	const steps = look === undefined || look.dirty > 0 || hub.seen === undefined ? [] : stepsOf(hub.seen, look.ahead);
	const asking = pulls && hub.seen === undefined && hub.error === undefined;
	/** What stands beside the request, or in its place while there is none. */
	const lines: readonly Line[] = [
		...(said !== "" ? [{ Icon: CheckIcon, says: said }] : []),
		...(look === undefined ? [{ Icon: HistoryIcon, says: t("looking") }] : []),
		...(look !== undefined && look.dirty > 0 ? [{ Icon: EditIcon, says: t("uncommitted", look.dirty) }] : []),
		...(asking ? [{ Icon: HistoryIcon, says: t("asking") }] : []),
		...(said === "" && !asking && own > 0 && pull?.state !== "open"
			? [{ Icon: ArrowUpwardIcon, says: t("ahead", own, base) }]
			: []),
		...(said === "" && !asking && look !== undefined && look.behind > 0 && pull?.state !== "open"
			? [{ Icon: ArrowDownwardIcon, says: t("behind", look.behind, base) }]
			: []),
		...(lacks === ""
			? []
			: [
					{
						Icon: WarningIcon,
						says:
							lacks === "ghMissing"
								? t("needsGh")
								: lacks === "ghSignedOut"
									? t("needsSignIn")
									: t("needsGitHub", hub.seen?.host ?? ""),
						waits: true,
					},
				]),
		...(conflict === undefined
			? []
			: [{ Icon: WarningIcon, says: t("conflict", conflict.files.join(", ")), waits: true }]),
	];
	const standing: readonly Line[] =
		lines.length > 0 || pull !== null ? lines : [{ Icon: CheckIcon, says: t("clean", base) }];
	const trouble = action.error ?? why ?? hub.error;
	const lost =
		look === undefined || (look.dirty === 0 && own === 0)
			? undefined
			: [look.dirty > 0 ? t("uncommitted", look.dirty) : "", own > 0 ? t("ahead", own, base) : ""]
					.filter((line) => line !== "")
					.join(" ");
	/** Does something with the copy and looks at it anew, one press at work until both are through. */
	const act = <T,>(does: (ctx: Context) => Promise<T>) => {
		setSaid("");
		setConflict(undefined);
		return action.run(async (ctx) => {
			try {
				return await does(ctx);
			} finally {
				// Also when it was refused: it may be because it isn't as it was seen.
				await Promise.all([again(), pulls ? hub.refresh() : undefined]);
				stirred();
			}
		});
	};
	const land = () =>
		act(async (ctx) => {
			const done = await tree.land({}, ctx);
			if (done.kind === "conflict") setConflict(done);
			else setSaid(t(!done.pushed ? "landedHere" : done.local ? "landed" : "landedApart", done.commits, base));
		});
	const update = () =>
		act(async (ctx) => {
			const done = await tree.update({}, ctx);
			if (done.kind === "conflict") setConflict(done);
			else setSaid(t("updated"));
		});
	/** GitHub says that it conflicts, the copy knows in which files: one press for both. */
	const resolve = async (close: () => void) => {
		const done = await act(async (ctx) => {
			const updated = await tree.update({}, ctx);
			if (updated.kind === "updated") setSaid(t("updated"));
			return updated;
		});
		if (done.kind === "done" && done.value.kind === "conflict")
			await ask(t("askResolve", base, done.value.files.join(", ")), close);
	};
	const publish = () => act((ctx) => tree.publish({}, ctx));
	const merge = async () => {
		if (pull === null) return;
		const { number, head } = pull;
		await act(async (ctx) => {
			const done = await tree.merge({ number, head }, ctx);
			if (!done.merged) setSaid(t("queued", number));
			else if (!done.local) setSaid(t("mergedApart", number, base));
		});
	};
	/** Says `words` to the agent as the person, and shows the conversation; `comments`: those in them, new no more. */
	const ask = async (words: string, close: () => void, comments: string[] = []) => {
		const done = await action.run(async (ctx) => {
			await send?.submit({ parts: [words], whenBusy: "followUp", requestId: uuidv7() }, ctx);
			if (comments.length > 0) await tree.heard({ comments }, ctx);
		});
		if (done.kind === "done") close();
	};
	const take = async (step: Step, close: () => void) => {
		if (step === "update") return update();
		if (step === "resolve") return resolve(close);
		if (step === "merge") return merge();
		if (step === "open" || step === "more" || pull === null) return publish();
		if (step === "checks") return ask(t("askChecks", pull.number, failedOf(pull)), close);
		const comments = pull.comments.map(({ id }) => id);
		return ask(t("askComments", pull.number, writtenOf(pull)), close, comments);
	};
	const can = (step: Step) => send !== undefined || !["checks", "comments", "resolve"].includes(step);
	const doable = steps.filter(can);
	const first = waits(doable[0], pull) ? undefined : doable[0];
	const others = doable.filter((step) => step !== first);
	/** The first of these that there is to do. */
	const next = (close: () => void) => {
		const { pending } = action;
		if (conflict !== undefined)
			return send === undefined ? null : (
				<Next
					data={{ "data-tung-worktree-resolve": "" }}
					onPress={() => ask(t("askResolve", base, conflict.files.join(", ")), close)}
					pending={pending}
				>
					{t("resolve")}
				</Next>
			);
		if (look === undefined) return null;
		if (look.dirty > 0)
			return send === undefined ? null : (
				<Next
					data={{ "data-tung-worktree-commit": "" }}
					onPress={() => ask(t("askCommit"), close)}
					pending={pending}
				>
					{t("commit")}
				</Next>
			);
		if (lacks === "notGitHub")
			return goes === undefined ? null : (
				<Next data={{ "data-tung-worktree-elsewhere": "" }} onPress={() => open("goes", close)} pending={pending}>
					{t("goesOther")}
				</Next>
			);
		if (lacks !== "")
			return send === undefined ? null : (
				<Next
					data={{ "data-tung-worktree-set-up": "" }}
					onPress={() => ask(t("askSetUp"), close)}
					pending={pending}
				>
					{t("setUp")}
				</Next>
			);
		if (pulls && hub.seen === undefined)
			return asking ? null : (
				<Next data={{ "data-tung-worktree-try": "" }} onPress={() => act(async () => {})} pending={pending}>
					{t("tryAgain")}
				</Next>
			);
		if (pulls)
			return first === undefined ? null : (
				<Next data={{ "data-tung-worktree-step": first }} onPress={() => take(first, close)} pending={pending}>
					{nameOf(first)}
				</Next>
			);
		if (look.ahead > 0)
			return (
				<Next data={{ "data-tung-worktree-land": "" }} onPress={land} pending={pending}>
					{t(look.shared ? "push" : "merge", base)}
				</Next>
			);
		return null;
	};
	const open = (what: "goes" | "leave", close: () => void) => {
		asks.current = what;
		close();
	};
	if (step === "goes" && goes !== undefined)
		return <GoesSheet again={again} base={base} goes={goes} onClose={() => setStep("tree")} />;
	if (step === "leave")
		return (
			<ConfirmSheet
				act={t("leave")}
				data={{ "data-tung-worktree-sheet": "leave" }}
				onClose={onClose}
				onConfirm={async (ctx) => {
					await tree.leave({}, ctx);
				}}
				text={lost === undefined ? t("leaveClean") : t("leaveLoses", lost)}
				title={t("leaveTitle")}
			/>
		);
	return (
		<RowSheet
			data={{ "data-tung-worktree-sheet": "tree" }}
			Icon={CallSplitIcon}
			line={t("copyOf", base)}
			onClose={() => {
				if (asks.current === undefined) return onClose();
				setStep(asks.current);
				asks.current = undefined;
			}}
			title={now.name}
		>
			{({ close }) => (
				<div className={styles.body}>
					<div className={styles.standing} data-tung-worktree-standing="">
						{pull === null ? null : <PullRow base={base} pull={pull} unsent={hub.seen?.unsent ?? 0} />}
						{standing.map(({ Icon, says, waits = false }) => (
							<RowNote data={waits ? { "data-waits": "" } : undefined} Icon={Icon} key={says}>
								{says}
							</RowNote>
						))}
						{trouble === undefined ? null : (
							<RowNote data={{ "data-trouble": "" }} Icon={ErrorIcon}>
								<ErrorLine text={trouble} />
							</RowNote>
						)}
					</div>
					{next(close)}
					<RowList>
						{conflict !== undefined
							? null
							: others.map((step) => (
									<ActionRow
										data={{ "data-tung-worktree-step": step }}
										disabled={action.pending}
										Icon={STEP_ICONS[step]}
										key={step}
										label={nameOf(step)}
										onChoose={() => take(step, close)}
										plain
									/>
								))}
						{look !== undefined &&
						look.dirty === 0 &&
						look.behind > 0 &&
						conflict === undefined &&
						!steps.includes("update") ? (
							<ActionRow
								data={{ "data-tung-worktree-update": "" }}
								disabled={action.pending}
								Icon={DownloadIcon}
								label={t("update", base)}
								onChoose={update}
								plain
							/>
						) : null}
						{goes === undefined ? null : (
							<GoesRow base={base} onOpen={() => open("goes", close)} pulls={goes.settings.pulls} />
						)}
						<ActionRow
							danger
							data={{ "data-tung-worktree-leave": "" }}
							disabled={action.pending || look === undefined}
							Icon={DeleteIcon}
							label={t("leave")}
							onChoose={() => open("leave", close)}
						/>
					</RowList>
				</div>
			)}
		</RowSheet>
	);
}
