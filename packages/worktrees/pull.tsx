// A worktree's pull request in its sheet: how it stands on GitHub, seen at a glance, and what to do next with it.
import {
	ArrowUpwardIcon,
	CloseIcon,
	ErrorIcon,
	ForumIcon,
	type Held,
	HistoryIcon,
	OpenInNewIcon,
	RowNote,
	TaskAltIcon,
	useAction,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, useEffect, useEffectEvent, useState } from "react";
import type { Pull, PullLook, Worktree } from "./contract.ts";
import { MergedSign } from "./git-signs.tsx";
import { messages } from "./messages.ts";
import styles from "./sheet.module.css";

/** How often GitHub is asked again while it has something running. */
const AGAIN = 20_000;
/** As many failed checks are named, and as many of those who wrote. */
const CHECKS = 3;
const PEOPLE = 2;

const failed = ({ checks }: Pull) => checks.filter(({ state }) => state === "failed");
const running = ({ checks }: Pull) => checks.filter(({ state }) => state === "running");

/** The worktree's pull request, asked for while `on`: `seen` is `undefined` until GitHub has answered. */
export function usePull(tree: Held<typeof Worktree, readonly []>["plain"], on: boolean) {
	const [seen, setSeen] = useState<PullLook>();
	const asking = useAction(tree);
	const ask = async () => {
		const done = await asking.overlap((ctx) => tree.pull({}, ctx));
		if (done.kind === "done") setSeen(done.value);
		return done.kind === "done";
	};
	const again = useEffectEvent(ask);
	useEffect(() => {
		if (on) void again();
	}, [on]);
	const pull = seen?.pull ?? undefined;
	const moves = on && pull?.state === "open" && (running(pull).length > 0 || pull.holds === "unknown");
	useEffect(() => {
		if (!moves) return;
		const timer = setInterval(() => void again(), AGAIN);
		return () => clearInterval(timer);
	}, [moves]);
	return {
		seen: on ? seen : undefined,
		error: on ? asking.error : undefined,
		pending: asking.pending,
		/** After something was done with it: what was seen stays until the answer, and goes without one. */
		refresh: async () => {
			if (!(await ask())) setSeen(undefined);
		},
	};
}

/** Its colour: it is well, merged, it is broken, it waits on the person; none while it is with others. */
type Mood = "well" | "merged" | "broken" | "waits" | "";
type Standing = { readonly mood: Mood; readonly Icon: ComponentType; readonly says: string };

/** The one thing that counts most about how the request stands. */
function useStanding(pull: Pull, unsent: number, base: string): Standing {
	const { t } = useMessages(messages);
	const [broken, going] = [failed(pull).length, running(pull).length];
	if (pull.state === "merged") return { mood: "merged", Icon: MergedSign, says: t("merged") };
	if (pull.state === "closed") return { mood: "", Icon: CloseIcon, says: t("closed") };
	// What GitHub says of it is about older work.
	if (unsent > 0) return { mood: "", Icon: ArrowUpwardIcon, says: t("unsent", unsent) };
	if (broken > 0)
		return { mood: "broken", Icon: ErrorIcon, says: t("checksFailed", broken, failed(pull)[0]?.name ?? "") };
	if (pull.holds === "conflict") return { mood: "waits", Icon: WarningIcon, says: t("conflicts", base) };
	if (pull.holds === "changes") return { mood: "waits", Icon: WarningIcon, says: t("changes") };
	if (pull.holds === "draft") return { mood: "waits", Icon: WarningIcon, says: t("draft") };
	if (pull.holds === "behind") return { mood: "waits", Icon: WarningIcon, says: t("behindBase", base) };
	if (going > 0) return { mood: "", Icon: HistoryIcon, says: t("checksRunning", going, pull.checks.length) };
	if (pull.holds === "blocked") return { mood: "waits", Icon: WarningIcon, says: t("blocked") };
	if (pull.holds !== "") return { mood: "", Icon: HistoryIcon, says: t(pull.holds) };
	return { mood: "well", Icon: TaskAltIcon, says: t("ready", pull.checks.length) };
}

/** Keeps a sign's room, so that the words under others' stand in line with them. */
const NoSign = () => <svg aria-hidden="true" />;

/** The first of `all`, and how many are left; never "1 more", which takes the room of the one it is. */
function fewOf<T>(all: readonly T[], most: number): { readonly some: readonly T[]; readonly more: number } {
	const some = all.length <= most ? all : all.slice(0, most - 1);
	return { some, more: all.length - some.length };
}

/** The request as one row, pressed to see it on GitHub; under it what failed and what was written. */
export function PullRow({
	pull,
	unsent,
	base,
}: {
	readonly pull: Pull;
	readonly unsent: number;
	readonly base: string;
}) {
	const { t } = useMessages(messages);
	const { mood, Icon, says } = useStanding(pull, unsent, base);
	// One is named in the line above.
	const broken = mood === "broken" && failed(pull).length > 1 ? fewOf(failed(pull), CHECKS) : undefined;
	const people = fewOf([...new Set(pull.comments.map(({ by }) => by))], PEOPLE);
	const who = `${people.some.join(", ")}${people.more === 0 ? "" : ` ${t("andMore", people.more)}`}`;
	const [comment] = pull.comments;
	return (
		<>
			<RowNote data={{ "data-tung-worktree-mood": mood }} end={<OpenInNewIcon />} Icon={Icon}>
				<a
					className={styles.pull}
					data-tung-worktree-pull={pull.state}
					href={pull.url}
					rel="noopener noreferrer"
					target="_blank"
				>
					<span className={styles.pullTitle}>{pull.title}</span>
					<span className={styles.pullStands}>{t("numbered", pull.number, says)}</span>
				</a>
			</RowNote>
			{broken === undefined ? null : (
				<RowNote Icon={NoSign}>
					<span className={styles.names}>
						{broken.some.map(({ name, url }) => (
							<span key={`${name} ${url}`}>{name}</span>
						))}
						{broken.more === 0 ? null : <span>{t("andMore", broken.more)}</span>}
					</span>
				</RowNote>
			)}
			{pull.state !== "open" || comment === undefined ? null : (
				<RowNote Icon={ForumIcon}>
					<span className={styles.few}>
						{pull.comments.length === 1
							? t("comment", comment.by, comment.says.trim().replace(/\s+/g, " "))
							: t("comments", pull.comments.length, who)}
					</span>
				</RowNote>
			)}
		</>
	);
}

/** Something to do with a request. */
export type Step = "open" | "more" | "update" | "resolve" | "checks" | "comments" | "merge";

/** What there is to do with it, the best first; `ahead`: the commits the base lacks. */
export function stepsOf({ pull, unsent, lacks }: PullLook, ahead: number): Step[] {
	if (lacks !== "") return [];
	if (pull === null || pull.state === "closed") return ahead > 0 ? ["open"] : [];
	// Merged as one commit, the worktree's own still count as new until it is brought up to date.
	if (pull.state === "merged") return unsent > 0 ? ["open"] : ahead > 0 ? ["update"] : [];
	const comments: Step[] = pull.comments.length > 0 ? ["comments"] : [];
	if (unsent > 0) return ["more", ...comments];
	const merge: Step[] = pull.holds === "" ? ["merge"] : [];
	if (failed(pull).length > 0) return ["checks", ...comments, ...merge];
	if (pull.holds === "conflict") return ["resolve", ...comments];
	if (pull.holds === "behind") return ["update", ...comments];
	return [...comments, ...merge];
}

/** Whether a step waits for a person who looks for it: a merge that the checks haven't had their say on. */
export const waits = (step: Step | undefined, pull: Pull | null): boolean =>
	step === "merge" && pull !== null && running(pull).length > 0;

/** What a step is called. */
export function useStepName(pull: Pull | null, base: string): (step: Step) => string {
	const { t } = useMessages(messages);
	return (step) => {
		if (step === "open" || pull === null) return t("open");
		if (step === "more") return t("more", pull.number);
		if (step === "update") return t("update", base);
		if (step === "resolve") return t("resolve");
		if (step === "checks") return t("sendChecks", failed(pull).length);
		if (step === "comments") return t("sendComments", pull.comments.length);
		return failed(pull).length + running(pull).length > 0 ? t("mergeAnyway") : t("merge", base);
	};
}

/** The failed checks as the agent reads them. */
export const failedOf = (pull: Pull): string =>
	failed(pull)
		.map(({ name, url }) => (url === "" ? `- ${name}` : `- ${name}: ${url}`))
		.join("\n");

/** The new comments as the agent reads them: who, where, and what they wrote as a quote. */
export const writtenOf = ({ comments }: Pull): string =>
	comments
		.map(({ by, at, says }) => `${by}${at === "" ? "" : `, on \`${at}\``}:\n${says.trim().replace(/^/gm, "> ")}`)
		.join("\n\n");
