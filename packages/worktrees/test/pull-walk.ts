// A pull request as a person meets it, on a desktop or on a phone (a test file each, side by side): chosen in the worktree's sheet, opened, a failing
// check and a comment sent to the agent, merged with a press; and what the sheet says where `gh` is missing. GitHub is
// the tests' own (`hub.ts`). Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; WORKTREES_SHOTS=<folder> keeps
// screenshots, WORKTREES_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { faults } from "./faults.ts";
import { commit, git, openShop, says, sheetSays, step, there } from "./pull-page.ts";

export function walk(size: "desktop" | "phone"): void {
	it(`takes work to main through a pull request, on a ${size}`, { skip: BROWSER_SKIP }, async () => {
		const { browser, server, hub, shop, press, openSheet, closeSheet, shot, close } = await openShop(size, [
			"I need you to sign in.",
			commit("test.ts", "Test it with a wallet"),
			"The check is fixed.",
			"The button stays black: that is Apple's rule.",
		]);
		try {
			// As ever, until someone chooses otherwise: straight to main.
			hub.uninstall();
			await openSheet();
			await browser.wait(there("[data-tung-worktree-land]"));
			await shot("main");
			await press('[data-tung-worktree-goes="main"]');
			await browser.wait(says("For the whole project"));
			await shot("choice");
			await browser.settled('[data-tung-worktree-sheet="goes"]');
			await browser.click('[data-pick-option="pull"]');
			await browser.wait(`!${there('[data-tung-worktree-sheet="goes"]')}`);
			await browser.wait(there('[data-tung-worktree-goes="pull"]'));
			await browser.wait(sheetSays("Pull requests need GitHub's gh tool, which isn't on this machine."));
			assert.equal(await browser.evaluate(there("[data-tung-worktree-land]")), false);
			await shot("no-gh");
			// Its next step: the agent puts it there, and says what the person has to do.
			await press("[data-tung-worktree-set-up]");
			await browser.wait(says("I need you to sign in."));
			assert.equal(await browser.evaluate(says("give me the code and the address to open")), true);

			hub.install();
			hub.keep({ check: "running", status: "UNSTABLE" });
			await openSheet();
			await browser.wait(there(step("open")));
			await shot("ready");
			await press(step("open"));
			await browser.wait(sheetSays("Add Apple Pay to the cart"));
			await browser.wait(sheetSays("#12 · 1 of 2 checks still running"));
			assert.equal(
				await browser.evaluate(`document.querySelector("[data-tung-worktree-pull]").href`),
				"https://github.com/ann/shop/pull/12",
			);
			assert.equal(
				await browser.evaluate(there(`li ${step("merge")}`)),
				true,
				"a row, not the one thing to do next",
			);
			await shot("running");
			assert.equal(await git(hub.shared, "log", "--format=%s", "main"), "The shop");
			await closeSheet();

			hub.keep({ check: "failed" });
			await openSheet();
			await browser.wait(sheetSays("#12 · A check failed: test"));
			await shot("failed");
			await press(step("checks"));
			await browser.wait(says("The check is fixed."));
			assert.equal(await browser.evaluate(says("https://github.com/ann/shop/actions/runs/7/job/8")), true);

			await openSheet();
			await browser.wait(sheetSays("#12 · 1 commit to push"));
			hub.keep({
				check: "passed",
				status: "BLOCKED",
				inline: [{ id: 3, user: { login: "ben" }, path: "pay.ts", line: 1, body: "Could it be blue?" }],
			});
			// What was seen stays until there is something newer: the sheet doesn't fall and rise under the finger.
			await browser.evaluate(`(() => {
				window.gone = 0;
				const watch = new MutationObserver(() => {
					if (document.querySelector("[data-tung-worktree-pull]") === null) window.gone++;
					if (document.querySelector('${step("comments")}') !== null) watch.disconnect();
				});
				watch.observe(document.body, { childList: true, subtree: true });
			})()`);
			await press(step("more"));
			await browser.wait(sheetSays("ben: Could it be blue?"));
			await browser.wait(sheetSays("#12 · Waits for a review"));
			assert.equal(await browser.evaluate("window.gone"), 0);
			assert.equal(await browser.evaluate(there(step("merge"))), false, "GitHub doesn't allow it");
			await shot("comment");
			await press(step("comments"));
			await browser.wait(says("The button stays black"));
			assert.equal(await browser.evaluate(says("Could it be blue?")), true);

			hub.keep({ status: "CLEAN" });
			await openSheet();
			await browser.wait(there(step("merge")));
			assert.equal(await browser.evaluate(sheetSays("Could it be blue?")), false, "the agent has it");
			await shot("merge");
			await press(step("merge"));
			await browser.wait(sheetSays("#12 · Merged"));
			await shot("merged");
			assert.equal(await git(hub.shared, "log", "-1", "--format=%s", "main"), "Add Apple Pay to the cart (#12)");
			assert.equal(await readFile(join(shop, "test.ts"), "utf8"), "test.ts\n");
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await close();
		}
	});
}
