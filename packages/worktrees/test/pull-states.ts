// Every state a pull request can be in, as the worktree's sheet shows it: each opened and measured, on a phone 390 and
// 420 wide or on a desktop (a test file each). WORKTREES_SHOTS=<folder> keeps each in light and dark.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import type { Kept } from "./hub.ts";
import { FAULTS, git, openShop, SHEET, says, sheetSays, there } from "./pull-page.ts";

const SET_UP = "Ask the agent to set it up";
const LONG_ERROR =
	"GraphQL: Resource not accessible by personal access token (repository.pullRequests.nodes.0.statusCheckRollup.contexts)";
const LONG =
	"Let people pay with Apple Pay in the cart, on the product page and in the checkout, with the wallet's own button and a fallback";
const LONG_CHECKS = [
	"CI / build-and-test (ubuntu-24.04, node 26.15.1, shard 1 of 4)",
	"CI / build-and-test (macos-15-xlarge, node 26.15.1, shard 2 of 4)",
	"end-to-end/browser-tests-on-a-very-long-unbroken-name-that-nobody-shortened",
	"license/cla",
];
const said = (login: string, body: string, id = login) => ({ id, author: { login }, body });

export function states(size: "desktop" | "phone"): void {
	it(`shows each state of a pull request, on a ${size}`, { skip: BROWSER_SKIP }, async () => {
		const { browser, hub, tree, shop, press, openSheet, closeSheet, shot, close } = await openShop(size, [
			"I sort it out.",
		]);
		const CALM: Partial<Kept> = {
			signedIn: true,
			check: "passed",
			checks: null,
			status: "CLEAN",
			draft: false,
			review: null,
			broken: "",
			slow: 0,
			comments: [],
			inline: [],
		};
		/** Opens it in a state: `words`, what is read in it; `next`, its main button (none: there must be none). */
		const look = async (name: string, words: string, next = "", change: Partial<Kept> = {}) => {
			hub.keep({ ...CALM, ...change });
			await openSheet();
			await browser.wait(sheetSays(words));
			const main = `(document.querySelector('${SHEET} button[class*="_next"]')?.textContent ?? "")`;
			await browser.wait(`${main} === ${JSON.stringify(next)}`);
			await pictures(name);
			await closeSheet();
		};
		const faults: string[] = [];
		const fits = async (name: string) => {
			for (const fault of await browser.evaluate<string[]>(FAULTS)) faults.push(`${name}: ${fault}`);
		};
		const pictures = async (name: string, sheet = SHEET) => {
			await browser.settled(sheet);
			await fits(name);
			await shot(`${name}-dark`);
			await browser.colorScheme("light");
			await shot(`${name}-light`, 350);
			if (size === "phone") {
				await browser.size({ ...PHONE, width: 420 });
				await shot(`${name}-420`, 350);
				await fits(`${name} at 420`);
				await browser.size(PHONE);
			}
			await browser.colorScheme("dark");
		};
		const pullIs = (change: Partial<Kept["pulls"][number]>) => {
			const [pull] = hub.kept.pulls;
			hub.keep({ pulls: [{ ...pull, ...change } as Kept["pulls"][number]] });
		};
		try {
			await look("01-main-ready", "1 commit not on main.", "Push to main");
			await openSheet();
			await press('[data-tung-worktree-goes="main"]');
			await browser.wait(there('[data-pick-option="pull"]'));
			await pictures("02-choice", '[data-tung-worktree-sheet="goes"]');
			await browser.settled('[data-tung-worktree-sheet="goes"]');
			await browser.click('[data-pick-option="pull"]');
			await browser.wait(`!${there('[data-tung-worktree-sheet="goes"]')}`);
			await browser.wait(there('[data-tung-worktree-goes="pull"]'));
			await closeSheet();
			hub.uninstall();
			await look("03-no-gh", "which isn't on this machine.", SET_UP);
			hub.install();
			await look("04-signed-out", "gh isn't signed in", SET_UP, { signedIn: false });
			await look("05-github-error", "GitHub: Resource not accessible", "Try again", { broken: LONG_ERROR });
			await git(shop, "remote", "set-url", "origin", "https://gitlab.example-company.com/ann/shop.git");
			await look("06-not-github", "on gitlab.example-company.com.", "Change where work goes");
			await git(shop, "remote", "set-url", "origin", "https://github.com/ann/shop.git");
			await look("07-ready", "1 commit not on main.", "Open a pull request");
			await openSheet();
			await press('[data-tung-worktree-step="open"]');
			await browser.wait(sheetSays("#12"));
			await closeSheet();
			const failing = { check: "failed", status: "UNSTABLE" } as const;
			const FIX = "Ask the agent to fix the check";
			// While GitHub takes its time, and with the keyboard on the request.
			if (process.env.WORKTREES_SHOTS !== undefined) {
				hub.keep({ slow: 2_000 });
				await openSheet();
				await browser.wait(sheetSays("Asking GitHub…"));
				await pictures("28-asking");
				await browser.wait(sheetSays("#12"));
				hub.keep({ slow: 0 });
				await browser.evaluate(`document.querySelector("[data-tung-worktree-pull]").focus({ focusVisible: true })`);
				await pictures("29-focus");
				hub.keep({ slow: 2_000 });
				await press('[data-tung-worktree-step="merge"]');
				hub.keep({ status: "BLOCKED" });
				await browser.wait(sheetSays("Working on it…"));
				await pictures("30-working");
				await browser.wait(sheetSays("Waits for a review"));
				await pictures("31-refused");
				await closeSheet();
			}
			await look("08-running", "1 of 2 checks still running", "", { check: "running", status: "UNSTABLE" });
			await look("09-failed", "A check failed", FIX, failing);
			await look("10-comment", "ben: Could it be blue?", "Send the comment to the agent", {
				status: "BLOCKED",
				comments: [said("ben", "Could it be blue?")],
			});
			await look("11-review", "Waits for a review", "", { status: "BLOCKED" });
			await look("12-changes", "A reviewer asked for changes", "", {
				status: "BLOCKED",
				review: "CHANGES_REQUESTED",
			});
			await look("13-blocked", "GitHub doesn't allow the merge yet", "", { status: "BLOCKED", review: "" });
			await look("14-conflict", "Conflicts with main", "Ask the agent to fix it", { status: "DIRTY" });
			await look("15-behind", "Needs what's new on main", "Bring in what's new on main", { status: "BEHIND" });
			await look("16-draft", "A draft", "", { draft: true });
			await look("17-unknown", "GitHub is still checking it", "", { status: "UNKNOWN" });
			await look("18-no-checks", "#12 · Ready to merge", "Merge into main", { checks: [] });
			await look("19-merge", "2 checks passed, ready to merge", "Merge into main");
			await look("20-merge-comments", "2 new comments from ben, cleo", "Send 2 comments to the agent", {
				comments: [said("ben", "Nice."), said("cleo", "Yes.")],
			});
			await writeFile(join(tree, "more.ts"), "1\n");
			await look("21-dirty", "1 file not committed.", "Ask the agent to commit");
			await git(tree, "add", ".");
			await git(tree, "commit", "-qm", "More");
			await look("22-unsent", "1 commit to push", "Push to #12", { ...failing, comments: [said("ben", LONG)] });
			await openSheet();
			await press('[data-tung-worktree-step="more"]');
			await browser.wait(sheetSays("A check failed"));
			await closeSheet();
			pullIs({ title: LONG });
			await look("23-long", "4 checks failed", "Ask the agent to fix the checks", {
				checks: [
					...LONG_CHECKS.map((name) => ({ name, state: "failed" as const })),
					{ name: "deploy preview", state: "running" },
				],
				status: "UNSTABLE",
				comments: [
					said("a-very-long-github-name-of-39-characters", "x"),
					...["ben", "cleo", "dependabot[bot]", "coderabbitai[bot]"].map((who) => said(who, "y")),
				],
			});
			pullIs({ state: "CLOSED", title: "Add Apple Pay to the cart", head: await git(tree, "rev-parse", "HEAD") });
			await look("24-closed", "Closed without a merge", "Open a pull request");
			pullIs({ state: "OPEN" });
			await openSheet();
			await press('[data-tung-worktree-step="merge"]');
			await browser.wait(sheetSays("#12 · Merged"));
			await pictures("25-merged");
			await closeSheet();
			// Both sides changed the same line: one press looks where, and has the agent sort it out.
			const other = join(shop, "../other");
			await git(shop, "clone", "-q", hub.shared, other);
			for (const [at, words] of [
				[other, "black"],
				[tree, "blue"],
			] as const) {
				await writeFile(join(at, "pay.ts"), `${words}\n`);
				await git(at, "-c", "user.name=Ben", "-c", "user.email=ben@example.com", "commit", "-qam", `In ${words}`);
			}
			await git(other, "push", "-q");
			await look("26-after-merge", "1 commit not on main.", "Open a pull request");
			await openSheet();
			await press('[data-tung-worktree-step="open"]');
			await browser.wait(sheetSays("#13"));
			await closeSheet();
			hub.keep({ status: "DIRTY" });
			await openSheet();
			await press('[data-tung-worktree-step="resolve"]');
			await browser.wait(says("resolve the conflicts in pay.ts."));
			await browser.wait(says("I sort it out."));
			await openSheet();
			await press("[data-tung-worktree-leave]");
			await browser.wait(there('[data-tung-worktree-sheet="leave"]'));
			await pictures("27-leave", '[data-tung-worktree-sheet="leave"]');
			assert.deepEqual(faults, []);
			assert.deepEqual(browser.errors, []);
		} finally {
			await close();
		}
	});
}

/** With a main branch of a name nobody shortened: what is cut by it, what is not. */
export function longBase(size: "desktop" | "phone"): void {
	it(`holds the name of a long branch, on a ${size}`, { skip: BROWSER_SKIP }, async () => {
		const base = "release/2026-december-mobile-checkout-and-wallets";
		const { browser, hub, press, openSheet, closeSheet, shot, close } = await openShop(size, [], base);
		const fits = async (name: string, sheet = SHEET) => {
			await browser.settled(sheet);
			// The branch may end in … in a line or a row; a sheet's button says it whole.
			const faults = await browser.evaluate<string[]>(FAULTS);
			const cut = ["A copy of", "To", "Push to"].map((words) => `cut off: ${words} ${base}`);
			assert.deepEqual(
				faults.filter((fault) => !cut.includes(fault)),
				[],
				name,
			);
			await shot(`long-branch-${name}`);
		};
		try {
			await openSheet();
			await browser.wait(sheetSays(`Push to ${base}`));
			await fits("ready");
			await press('[data-tung-worktree-goes="main"]');
			await fits("choice", '[data-tung-worktree-sheet="goes"]');
			await browser.click('[data-pick-option="pull"]');
			await browser.wait(`!${there('[data-tung-worktree-sheet="goes"]')}`);
			await press('[data-tung-worktree-step="open"]');
			await browser.wait(sheetSays("ready to merge"));
			await fits("merge");
			await closeSheet();
			hub.keep({ status: "BEHIND" });
			await openSheet();
			await browser.wait(sheetSays("Needs what's new"));
			await fits("behind");
		} finally {
			await close();
		}
	});
}
