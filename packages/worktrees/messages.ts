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
	hiddenLine:
		"Disabled here: new sessions work in the project's folder, and finished work goes straight to the main branch.",
	starts: "New sessions start in a copy",
	startsHint: "So they never edit the same files.",
	// The switch on the start screen.
	startOn: "New sessions here start in a copy of their own. Press to work in the project's folder.",
	startOff: "New sessions here work in the project's folder. Press to give each a copy of its own.",
	// The button in a session.
	move: "Work in a copy of the project",
	failed: "No worktree",
	moveTitle: "Work in a copy",
	moveText:
		"This session then never edits the files another one is editing. What isn't committed in the project's folder stays there.",
	moveAct: "Move to a copy",
	problem: (why: string) => `This session was to start in a worktree, but it works in the project's folder: ${why}`,
	// The sheet.
	line: (branch: string, base: string) => `${branch}, from ${base}`,
	copyOf: (base: string) => `A copy of ${base}`,
	looking: "Looking…",
	clean: (base: string) => `Nothing here that ${base} doesn't have.`,
	uncommitted: (n: number) => `${files(n)} not committed.`,
	ahead: (n: number, base: string) => `${commits(n)} that ${base} doesn't have.`,
	behind: (n: number, base: string) => `${base} has ${commits(n)} this copy doesn't.`,
	commit: "Ask the agent to commit",
	push: (base: string) => `Push to ${base}`,
	merge: (base: string) => `Merge into ${base}`,
	landing: "Working on it…",
	update: (base: string) => `Bring in what's new on ${base}`,
	updated: "Up to date.",
	landed: (n: number, base: string) => `${commits(n)} on ${base}, pushed.`,
	landedHere: (n: number, base: string) => `${commits(n)} on ${base}, on this machine.`,
	landedApart: (n: number, base: string) =>
		`${commits(n)} on ${base}, pushed. The project's folder doesn't have them yet: something there is in the way. Pull there when it's free.`,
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
	resolve: "Ask the agent to sort it out",
	// How finished work goes out, for the whole project.
	goes: "Finished work",
	goesFor: "In every session of this project",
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
		`The project's folder doesn't have #${n} yet: something there is in the way. Pull ${base} there when it's free.`,
	queued: (n: number) => `GitHub merges #${n} when its turn comes.`,
	// What pull requests need first.
	needsGh: "Pull requests need gh, GitHub's program, and this machine doesn't have it.",
	needsSignIn: "Pull requests need gh signed in to GitHub on this machine.",
	needsGitHub: (host: string) =>
		`Pull requests need GitHub, and this repository is ${host === "" ? "not on it" : `on ${host}`}.`,
	setUp: "Ask the agent to set it up",
	tryAgain: "Try again",
	leave: "Delete this copy",
	leaveTitle: "Delete this copy?",
	leaveClean: "The session goes back to the project's folder.",
	leaveLoses: (what: string) => `This is lost: ${what} The session goes back to the project's folder.`,
	// What is sent to the agent.
	askCommit: "Commit your work on this branch.",
	askResolve: (base: string, names: string) =>
		`Rebase this branch onto the newest ${base} and resolve the conflicts in ${names}. Keep what both sides meant to do, then check that it still works.`,
	askChecks: (n: number, checks: string) =>
		`These checks failed on pull request #${n}:\n\n${checks}\n\nFind out why (\`gh run view <run> --log-failed\` shows a GitHub Actions run), fix it and commit. I push it.`,
	askSetUp:
		"Get GitHub's program `gh` working on this machine, so this project's pull requests do. Install it if it is missing. If it isn't signed in, run `gh auth login --hostname github.com --git-protocol https --web`, give me the code and the address to open, and wait until I have done it.",
	askComments: (n: number, written: string) =>
		`New comments on pull request #${n}:\n\n${written}\n\nChange what they are right about and commit; I push it. Tell me where you see it differently, and why.`,
	// Refusals.
	ghMissing:
		"Pull requests need GitHub's program gh on this session's machine, and it isn't there. Install it from cli.github.com.",
	ghSignedOut: "gh isn't signed in to GitHub on this session's machine. Run gh auth login in a terminal there.",
	notGitHub: (host: string) =>
		`${host === "" ? "This repository has no remote named origin on GitHub" : `This repository is on ${host}, and gh knows no GitHub there`}. Pull requests work with GitHub only: choose to push instead.`,
	github: (words: string) => `GitHub: ${words}`,
	theirs: "Nothing pushed: someone else added commits to this branch on GitHub. Ask the agent to bring them in first.",
	moved: "Nothing merged: the pull request isn't as you saw it any more. Look again.",
	notMergeable: "GitHub doesn't allow this merge now.",
	git: (words: string) => `Git: ${words}`,
	unreachable: "The machine this session works on can't be reached, or has no worktrees (Windows).",
	noRepository: "This session's folder is in no git repository with a commit.",
	noBranch: "The project's folder is on no branch. Check one out there first.",
	already: "This session's folder is a worktree already.",
	none: "This session has no worktree.",
	working: "The agent is still working. Wait until it is done, or stop it.",
	dirty: (n: number) => `${files(n)} not committed. Commit first.`,
	nothing: "There is nothing new to push.",
};
export const messages = worktreesPlugin.messages({ en });

/** One of them in English: for the agent, and for a log. */
export function inEnglish({ key, params }: ReturnType<typeof messages.message>): string {
	const text = en[key as keyof typeof en] as string | ((...params: readonly unknown[]) => string);
	return typeof text === "string" ? text : text(...(params ?? []));
}
