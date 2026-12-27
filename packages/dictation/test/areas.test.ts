// The microphone in a field for longer words that is no message box: what is said goes in after what is written, for the
// form that has it. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; DICTATION_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { open, there } from "./pretended.ts";

const FIELD = "[data-coordinator-make] textarea";
const FOOT = `${FIELD} + *`;
const BESIDE = ["coordinator", ...(process.env.DICTATION_BESIDE?.split(",") ?? []).filter((name) => name !== "")];

for (const viewport of [PHONE, DESKTOP])
	it(
		`takes what is said into a form, on ${viewport === PHONE ? "a phone" : "a desktop"}`,
		{ skip: BROWSER_SKIP, timeout: 45_000 },
		async (t) => {
			const { page, browser, close, pretend, shoot } = await open(viewport, t.signal, BESIDE);
			const name = viewport === PHONE ? "phone" : "desktop";
			const press = (which: string) => browser.click(`${FOOT} ${which}`);
			const LAID = `(() => { const field = document.querySelector("${FIELD}").getBoundingClientRect(); const foot = document.querySelector("${FOOT}").getBoundingClientRect(); return Math.abs(field.bottom - foot.bottom) + Math.abs(field.left - foot.left) + Math.abs(field.right - foot.right); })()`;
			try {
				await page.open("/?app=tung.coordinator.app");
				await browser.click("[data-page-act]");
				await browser.wait(there(`${FOOT} [data-tung-dictate]`));
				await browser.type("[data-coordinator-make-name]", "186 Coffee");
				await browser.type(FIELD, "Open on 3 March.");
				// A sheet still on its way in moves from under a press.
				const stands = async (selector: string) => {
					await browser.wait(there(selector));
					for (let last = -1, y = 0; last !== y; ) {
						last = (await browser.box(selector)).y;
						await new Promise((done) => setTimeout(done, 100));
						y = (await browser.box(selector)).y;
					}
				};
				await stands(FIELD);
				assert.ok((await browser.evaluate<number>(LAID)) < 1, "at the field's foot");
				await shoot(`${name}-area`);
				await press("[data-tung-dictate]");
				await browser.wait(there(`${FOOT} [data-tung-dictating=recording] canvas`));
				await new Promise((done) => setTimeout(done, 1500));
				await shoot(`${name}-area-recording`);
				const over = `(() => { const foot = document.querySelector("${FOOT}").getBoundingClientRect(); return document.querySelector('${FOOT} [data-tung-dictation=use]').getBoundingClientRect().right - foot.right; })()`;
				assert.ok((await browser.evaluate<number>(over)) <= -4, "Stop is inside the field");
				// What is written never runs under the row.
				const kept = `(() => { const field = document.querySelector("${FIELD}"); return field.offsetHeight - field.clientHeight - document.querySelector("${FOOT}").offsetHeight; })()`;
				assert.ok((await browser.evaluate<number>(kept)) >= 0, "the field keeps room for it");
				assert.equal(await browser.evaluate(there(`${FOOT} [data-tung-dictation=send]`)), false, "nothing to send");
				const text =
					"Find suppliers for milk and beans, write a spring menu and ask the city which permits we need.";
				await pretend({ written: { kind: "written", text } });
				await press("[data-tung-dictation=use]");
				await browser.wait(
					`document.querySelector("${FIELD}").value === ${JSON.stringify(`Open on 3 March. ${text}`)}`,
				);
				await browser.wait(there(`${FOOT} [data-tung-dictate]`));
				assert.ok((await browser.evaluate<number>(LAID)) < 1, "still there as the field grew");
				await shoot(`${name}-area-written`);
				// The form has the words, not only the field.
				await browser.click("[data-coordinator-make-go]");
				await browser.wait(`location.pathname !== "/" && ${there("[data-coordinator-name]")}`);
				await browser.click("[data-coordinator-name]");
				// Pressed in the page, as the sheet is still on its way in.
				const goal = '[data-coordinator-act="goal"]';
				await browser.wait(there(goal));
				await browser.evaluate(`document.querySelector(${JSON.stringify(goal)}).click()`);
				await browser.wait(
					`document.querySelector("textarea[data-coordinator-goal]")?.value.endsWith("which permits we need.")`,
				);
				assert.deepEqual(browser.errors, []);
			} finally {
				await close();
			}
		},
	);
