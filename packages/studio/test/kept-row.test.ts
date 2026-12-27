// The row a person reads stays where it is while older ones are drawn over it and the agent works, also where the browser
// keeps no row, as Safari's does for a whole visit now and then. Chromium always keeps it, so here it is told not to.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { BROWSER_SKIP, callAnswer, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { openThread, REPORT, type Step } from "./thread.ts";
import { together } from "./together.ts";

const { it, run } = together("The row a person reads", 2);

const steps = Array.from({ length: 60 }, (_, at): Step => {
	const calls = Array.from({ length: 4 }, (_, n) => callAnswer("bash", { command: `echo ${n}` }));
	const answers = [
		...calls,
		`Turn ${at}. ${"What was asked is on main, and nothing waits.\n\n".repeat(1 + (at % 4))}`,
	];
	return at % 3 === 0 ? { by: "you", text: `Question ${at}`, answers } : { by: "Polish", text: REPORT, answers };
});
const LIST = `document.querySelector("[data-transcript-scroller]")`;
const START = `document.querySelector('[data-transcript-edge="start"]') !== null`;

/** A turn up to near the top of what is drawn, and how far each frame then painted has the row in sight from its place. */
const READ = `(async () => {
	const list = ${LIST};
	const rows = list.firstElementChild;
	// As it is painted: after everybody else's look at the new sizes.
	const painted = () => new Promise((done) => requestAnimationFrame(() => {
		const last = new ResizeObserver(() => { last.disconnect(); done(); });
		last.observe(list);
	}));
	list.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
	list.scrollTop = Math.min(690, list.scrollTop - 300);
	await painted();
	const from = list.getBoundingClientRect().top;
	const row = [...rows.children].find((one) => one.dataset.rowKey !== "edge" && one.getBoundingClientRect().height > 0 && one.getBoundingClientRect().bottom > from + 60);
	const top = row.getBoundingClientRect().top;
	let off = 0;
	for (const end = performance.now() + 900; performance.now() < end; ) {
		await painted();
		off = Math.max(off, row.isConnected ? Math.abs(row.getBoundingClientRect().top - top) : Infinity);
	}
	return { off, rows: rows.children.length };
})()`;

for (const keeps of [true, false])
	it(
		`stays in its place where the browser ${keeps ? "keeps" : "doesn't keep"} it`,
		{ skip: BROWSER_SKIP },
		async () => {
			const script = [...Array.from({ length: 60 }, () => callAnswer("bash", { command: "sleep 1" })), "Done."];
			const { browser, close, open, say } = await openThread({ viewport: PHONE, steps, script, beside: [] });
			try {
				await open();
				await browser.wait(`document.querySelector('[data-studio-chat="rest"]') !== null`);
				await say({ by: "you", text: "Go on" });
				await browser.wait(`document.querySelector("[data-composer-stop]") !== null`);
				await browser.wait(`${LIST}.scrollHeight - ${LIST}.clientHeight - ${LIST}.scrollTop <= 4`);
				if (!keeps)
					await browser.evaluate(`(() => {
					const none = new CSSStyleSheet();
					none.replaceSync("[data-transcript-scroller] { overflow-anchor: none !important; }");
					document.adoptedStyleSheets = [...document.adoptedStyleSheets, none];
				})()`);
				const count = `${LIST}.firstElementChild.children.length`;
				const first = await browser.evaluate<number>(count);
				// On and on, to where the conversation starts.
				for (let turn = 0; turn < 12 && !(await browser.evaluate<boolean>(START)); turn++) {
					const read = await browser.evaluate<{ readonly off: number; readonly rows: number }>(READ);
					assert.ok(read.off <= 3, `turn ${turn}: ${read.off}px off with ${read.rows} rows`);
				}
				assert.ok((await browser.evaluate<number>(count)) > 2 * first, "older rows came");
				assert.equal(await browser.evaluate(START), true);
				// Back at its end the chat follows again.
				await browser.click("[data-transcript-to-end] button");
				await browser.wait(`${LIST}.scrollHeight - ${LIST}.clientHeight - ${LIST}.scrollTop <= 4`);
				await say({ by: "you", text: "And one more thing\n".repeat(12) });
				await browser.wait(`${LIST}.textContent.includes("And one more thing")`);
				await browser.wait(`${LIST}.scrollHeight - ${LIST}.clientHeight - ${LIST}.scrollTop <= 4`);
				assert.deepEqual(browser.errors, []);
			} finally {
				await close();
			}
		},
	);

run();
