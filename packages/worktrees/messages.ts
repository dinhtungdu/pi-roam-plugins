// The texts people read.
import { worktreesPlugin } from "./plugin.ts";

const files = (n: number) => (n === 1 ? "1 file" : `${n} files`);
const commits = (n: number) => (n === 1 ? "1 commit" : `${n} commits`);

const en = {
	worktree: "Worktree",
	// The settings of a place.
	settings: "Worktrees",
	tickRead: "See how sessions use worktrees",
	tickEdit: "Change how sessions use worktrees",
	hiddenLine: "Disabled here: sessions use the project's folder, and finished work goes straight to the main branch.",
	starts: "New sessions start in a copy",
	startsHint: "So they never edit the same files.",
	// The switch on the start screen.
	startOn: "New sessions get their own copy. Press to use the project's folder.",
	startOff: "New sessions use the project's folder. Press to give each its own copy.",
	// The button in a session.
	move: "Work in a copy of the project",
	failed: "No worktree",
	moveTitle: "Work in a copy",
	moveText: "Sessions then never edit the same files. Uncommitted changes stay in the project's folder.",
	moveAct: "Move to a copy",
	problem: (why: string) => `Couldn't start in a worktree, so this session uses the project's folder: ${why}`,
	// The sheet.
	line: (branch: string, base: string) => `${branch}, from ${base}`,
	copyOf: (base: string) => `A copy of ${base}`,
	looking: "Looking…",
	clean: (base: string) => `No changes beyond ${base}.`,
	uncommitted: (n: number) => `${files(n)} not committed.`,
	ahead: (n: number, base: string) => `${commits(n)} not on ${base}.`,
	behind: (n: number, base: string) => `${commits(n)} behind ${base}.`,
	commit: "Ask the agent to commit",
	push: (base: string) => `Push to ${base}`,
	merge: (base: string) => `Merge into ${base}`,
	landing: "Working on it…",
	update: (base: string) => `Bring in what's new on ${base}`,
	updated: "Up to date.",
	landed: (n: number, base: string) => `${commits(n)} on ${base}, pushed.`,
	landedHere: (n: number, base: string) => `${commits(n)} on ${base}, on this machine.`,
	landedApart: (n: number, base: string) =>
		`${commits(n)} on ${base}, pushed. The project's folder wasn't updated: something there is in the way. Pull there later.`,
	pillLandAway: "Push and archive",
	pillLand: "Push to main",
	pillLanded: (base: string) => `On ${base}`,
	pillLandedAway: (base: string) => `On ${base} and archived`,
	// The end of the session's work: what is still to do, and where it is once that is done.
	pillOpen: (n: number) => (n === 0 ? "Open pull request" : `Push to #${n}`),
	pillDone: (base: string) => `On ${base} · Archive`,
	pillSent: (n: number) => `In #${n} · Archive`,
	pillMerged: (n: number) => `#${n} merged · Archive`,
	signLanded: (base: string) => `On ${base}`,
	signSent: (n: number) => `In pull request #${n}`,
	signMerged: (n: number) => `Pull request #${n} merged`,
	pillSentAway: (n: number) => `In #${n} and archived`,
	pillMergedAway: (n: number) => `#${n} merged and archived`,
	pillPull: (n: number) => (n === 0 ? "Open pull request" : `Open #${n}`),
	conflict: (names: string) => `Nothing changed. Both sides changed the same lines in ${names}.`,
	resolve: "Ask the agent to fix it",
	cantPush: "Couldn't push",
	// How finished work goes out, for the whole project.
	goes: "Finished work",
	goesFor: "For the whole project",
	goesMain: (base: string) => `To ${base}`,
	toMain: "Push to the main branch",
	goesPull: "Pull request",
	toPull: "Open a pull request",
	goesOther: "Change where work goes",
	// The pull request: its name, and in a few words how it stands.
	asking: "Asking GitHub…",
	numbered: (n: number, stands: string) => `#${n} · ${stands}`,
	merged: "Merged",
	closed: "Closed without a merge",
	unsent: (n: number) => `${commits(n)} to push`,
	checksFailed: (n: number, one: string) => (n === 1 ? `A check failed: ${one}` : `${n} checks failed`),
	checksRunning: (n: number, all: number) =>
		all === 1 ? "Its check is running" : `${n} of ${all} checks still running`,
	conflicts: (base: string) => `Conflicts with ${base}`,
	changes: "A reviewer asked for changes",
	draft: "A draft: mark it ready on GitHub",
	behindBase: (base: string) => `Needs what's new on ${base}`,
	review: "Waits for a review",
	blocked: "GitHub doesn't allow the merge yet",
	unknown: "GitHub is still checking it",
	ready: (checks: number) =>
		checks === 0 ? "Ready to merge" : `${checks === 1 ? "Its check" : `${checks} checks`} passed, ready to merge`,
	andMore: (n: number) => `and ${n} more`,
	comment: (who: string, words: string) => `${who}: ${words}`,
	comments: (n: number, who: string) => `${n} new comments from ${who}`,
	open: "Open a pull request",
	more: (n: number) => `Push to #${n}`,
	sendChecks: (n: number) => (n === 1 ? "Ask the agent to fix the check" : "Ask the agent to fix the checks"),
	sendComments: (n: number) => (n === 1 ? "Send the comment to the agent" : `Send ${n} comments to the agent`),
	mergeAnyway: "Merge anyway",
	mergedApart: (n: number, base: string) =>
		`The project's folder doesn't have #${n} yet: something there is in the way. Pull ${base} there later.`,
	queued: (n: number) => `#${n} is in GitHub's merge queue.`,
	// What pull requests need first.
	needsGh: "Pull requests need GitHub's gh tool, which isn't on this machine.",
	needsSignIn: "gh isn't signed in to GitHub on this machine.",
	needsGitHub: (host: string) =>
		`Pull requests need GitHub, and this repository is ${host === "" ? "not on it" : `on ${host}`}.`,
	setUp: "Ask the agent to set it up",
	tryAgain: "Try again",
	leave: "Delete this copy",
	leaveTitle: "Delete this copy?",
	leaveClean: "The session goes back to the project's folder.",
	leaveLoses: (what: string) => `You will lose: ${what} The session goes back to the project's folder.`,
	// What is sent to the agent.
	askCommit: "Commit your work on this branch.",
	askResolve: (base: string, names: string) =>
		`Rebase this branch onto the newest ${base} and resolve the conflicts in ${names}. Keep what both sides meant to do, then check that it still works.`,
	askPush: (base: string, words: string) =>
		`I couldn't push your work to ${base}. ${words}\n\nFind out why and fix it, then I push again. Force nothing. If only I can fix it, tell me what to do in plain words.`,
	askChecks: (n: number, checks: string) =>
		`These checks failed on pull request #${n}:\n\n${checks}\n\nFind out why (\`gh run view <run> --log-failed\` shows a GitHub Actions run), fix it and commit. I push it.`,
	askSetUp:
		"Get GitHub's program `gh` working on this machine, so this project's pull requests do. Install it if it is missing. If it isn't signed in, run `gh auth login --hostname github.com --git-protocol https --web`, give me the code and the address to open, and wait until I have done it.",
	askComments: (n: number, written: string) =>
		`New comments on pull request #${n}:\n\n${written}\n\nChange what they are right about and commit; I push it. Tell me where you see it differently, and why.`,
	// Refusals.
	ghMissing: "Pull requests need GitHub's gh tool on this session's machine. Install it from cli.github.com.",
	ghSignedOut: "gh isn't signed in to GitHub on this session's machine. Run gh auth login in a terminal there.",
	notGitHub: (host: string) =>
		`${host === "" ? "This repository's origin isn't on GitHub" : `This repository is on ${host}, and gh knows no GitHub there`}. Pull requests only work with GitHub: choose to push instead.`,
	github: (words: string) => `GitHub: ${words}`,
	theirs: "Not pushed: someone else added commits to this branch on GitHub. Ask the agent to bring them in first.",
	moved: "Not merged: the pull request has changed. Look again.",
	notMergeable: "GitHub doesn't allow this merge now.",
	git: (words: string) => `Git: ${words}`,
	offline: "Can't reach the server. Check the connection, then try again.",
	unreachable: "This session's machine can't be reached, or doesn't support worktrees (Windows).",
	noRepository: "This session's folder isn't in a git repository with a commit.",
	noBranch: "The project's folder isn't on a branch. Check one out there first.",
	already: "This session already has a worktree.",
	none: "This session has no worktree.",
	working: "The agent is still working. Wait, or stop it first.",
	dirty: (n: number) => `${files(n)} not committed. Commit first.`,
	nothing: "Nothing new to push.",
};
export const messages = worktreesPlugin.messages({ en });

/** One of them in English: for the agent, and for a log. */
export function inEnglish({ key, params }: ReturnType<typeof messages.message>): string {
	const text = en[key as keyof typeof en] as string | ((...params: readonly unknown[]) => string);
	return typeof text === "string" ? text : text(...(params ?? []));
}
