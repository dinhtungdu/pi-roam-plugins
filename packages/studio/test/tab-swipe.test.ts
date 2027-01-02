// A session's tabs on a phone go by a swipe, as Coordinator's do, and before the first lies the list of sessions:
// left from Chat to the next tab, right back to Chat, right on Chat opens the list. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { named, open } from "./pi.ts";

const SHOWN = `document.querySelector("[data-coding-strip-body]:not([hidden])")?.getAttribute("data-coding-strip-body")`;
const STILL = `!document.documentElement.hasAttribute("data-swipe-settling")`;
const LIST_OPEN = `document.documentElement.hasAttribute("data-studio-list-open")`;

it(
	"goes through a session's tabs by a swipe, and from Chat to the list",
	{ skip: BROWSER_SKIP, timeout: 60_000 },
	async () => {
		const { page } = await open(PHONE);
		const { browser } = page;
		try {
			await named(page, "Add Apple Pay");
			await browser.click("[data-studio-title]");
			const files = `[...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.startsWith("Files"))`;
			await browser.wait(`${files} !== undefined`);
			await browser.evaluate(`${files}.click()`);
			await browser.wait(`document.querySelectorAll("[data-coding-strip] [data-coding-chip]").length === 2`);
			await browser.wait(`${SHOWN} !== "transcript" && ${SHOWN} !== undefined`);
			const other = await browser.evaluate<string>(SHOWN);

			// Right from the second tab: Chat, and the list stays shut.
			await browser.swipe(60, 500, 360, 505);
			await browser.wait(`${SHOWN} === "transcript" && ${STILL}`);
			assert.equal(await browser.evaluate(LIST_OPEN), false);
			// Left from Chat: the tab after it.
			await browser.swipe(330, 500, 30, 505);
			await browser.wait(`${SHOWN} === ${JSON.stringify(other)} && ${STILL}`);
			assert.equal(await browser.evaluate(LIST_OPEN), false);
			// Back to Chat, then right once more: the list.
			await browser.swipe(60, 500, 360, 505);
			await browser.wait(`${SHOWN} === "transcript" && ${STILL}`);
			await browser.swipe(60, 500, 360, 505);
			await browser.wait(LIST_OPEN);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
		}
	},
);
