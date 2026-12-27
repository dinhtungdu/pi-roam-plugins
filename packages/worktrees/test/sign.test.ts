// Git's sign after a session's name in the sidebar, with Studio: there once the session's work is out, also where its
// agent pushed by hand, and gone while it works again. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// WORKTREES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { BROWSER_SKIP, callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { faults } from "./faults.ts";
import { openShop, says, there } from "./pull-page.ts";
import { comes } from "./shop.ts";

const SIGN = '[data-coding-rail] [data-studio-sign][aria-label="On main"]';
const TIME = "[data-coding-session-time]";
/** From the name's end to the sign, and how far their middles are apart. */
const GAP = `(() => {
	const sign = document.querySelector(${JSON.stringify(SIGN)}).getBoundingClientRect();
	const row = [...document.querySelectorAll("[data-coding-row-name]")].find((each) => each.textContent.length > 8);
	const name = row.getBoundingClientRect();
	const time = document.querySelector("${TIME}").getBoundingClientRect();
	return { after: sign.left - name.right, off: (sign.top + sign.bottom - name.top - name.bottom) / 2, before: time.left - sign.right };
})()`;

describe("the sidebar's sign", { skip: BROWSER_SKIP }, () => {
	for (const size of ["desktop", "phone"] as const)
		it(`says that a session's work is out, on a ${size}`, async () => {
			const { browser, server, tree, shot, close } = await openShop(
				size,
				[
					callAnswer("bash", { command: "git push -q origin HEAD:main" }),
					"It is on main.",
					callAnswer("bash", { command: "touch ../began; while [ ! -f ../go ]; do sleep 0.1; done" }),
					"Looked.",
				],
				"main",
				{ beside: ["studio"] },
			);
			const sidebar = async () => {
				if (size === "phone") await browser.click("[data-coding-rail-open]");
				await browser.wait(there("[data-coding-rail] [data-coding-row-name]"));
			};
			const say = async (words: string) => {
				if (size === "phone") await browser.click("[data-studio-write]");
				await browser.type("[data-coding-session] [data-message]", words);
				await browser.click("[data-coding-session] [data-composer-send]");
			};
			try {
				// Committed, on no other branch yet.
				if (size === "desktop") assert.equal(await browser.evaluate(there(SIGN)), false);
				await say("Push it.");
				await browser.wait(says("It is on main."));
				await browser.evaluate("document.activeElement?.blur()");
				await sidebar();
				await browser.wait(there(SIGN));
				assert.equal(await browser.evaluate(there(`${SIGN} [data-tung-git="merged"]`)), true);
				await shot("sign");
				const { after, off, before } = await browser.evaluate<Record<"after" | "off" | "before", number>>(GAP);
				assert.ok(after >= 4 && after <= 12, `right after the name: ${after}`);
				assert.ok(Math.abs(off) <= 1, `level with it: ${off}`);
				assert.ok(before >= 4, `clear of the time: ${before}`);
				// A long name is cut before the sign, and nothing leaves the row.
				await browser.evaluate(
					`[...document.querySelectorAll("[data-coding-row-name]")].find((each) => each.textContent.length > 8).textContent = "Add Apple Pay to the cart, the menu and the export of the orders"`,
				);
				const long = await browser.evaluate<Record<"after" | "off" | "before", number>>(GAP);
				assert.ok(long.after >= 4 && long.after <= 12 && long.before >= 4, `a long one: ${JSON.stringify(long)}`);
				if (size === "desktop") {
					const box = await browser.box("[data-coding-rail] [data-studio-sign]");
					await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x - 30, y: box.y + 8 });
					await shot("sign-long");
				} else await shot("sign-long");
				if (size === "desktop") {
					const folder = dirname(tree);
					await say("Look again.");
					await comes("the agent at work", () => existsSync(join(folder, "began")));
					await browser.wait(`!${there(SIGN)}`);
					await writeFile(join(folder, "go"), "");
					await browser.wait(there(SIGN));
				}
				assert.deepEqual(browser.errors, []);
				assert.deepEqual(faults(server.errors), []);
			} finally {
				await close();
			}
		});
});
