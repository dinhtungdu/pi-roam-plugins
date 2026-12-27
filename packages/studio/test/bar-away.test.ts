// A phone's chat without the bar at its foot, and the way out of it. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { StudioHome } from "../plugin.ts";
import { app, FIELD, isHome, open, shows, TUTOR, write } from "./pi.ts";
import { together } from "./together.ts";

const { it, run } = together("The bar, away in a chat", 2);

const WAY = "[data-studio-way]";
const bar = (is: string) => `(document.documentElement.dataset.studioBar ?? "here") === "${is}"`;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

it("leaves the chat its row, and comes up by the app's character", { skip: BROWSER_SKIP }, async () => {
	const { page, made } = await open(PHONE);
	const { browser } = page;
	const press = (selector: string) => browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
	const up = async () => {
		await press(WAY);
		await browser.wait(bar("up"));
		await pause(400);
	};
	try {
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
		await browser.wait(bar("away"));
		assert.equal(
			await browser.evaluate(
				`document.querySelector("[data-frame] > main").getBoundingClientRect().bottom === innerHeight`,
			),
			true,
		);
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
		// One line with the pill, at the row's start.
		const line = await browser.evaluate<number[]>(
			`["${WAY}", "[data-composer-field]"].flatMap((each) => { const { left, top, bottom } = document.querySelector(each).getBoundingClientRect(); return [left, (top + bottom) / 2]; })`,
		);
		assert.equal(line[0], 12);
		assert.ok(Math.abs(line[1]! - line[3]!) <= 1, `${line}`);

		// Up, in the row's place; Back, a press beside it and one on the app shown put it away and do no more.
		await up();
		assert.equal(
			await browser.evaluate(
				`document.querySelector("[data-composer-field]").checkVisibility({ visibilityProperty: true })`,
			),
			false,
		);
		await browser.evaluate("history.back()");
		await browser.wait(bar("away"));
		await shows(page, made.asks);
		await pause(400);
		await up();
		await press("[data-transcript-answer] p");
		await browser.wait(bar("away"));
		await pause(400);
		await up();
		await press(app(CodingApp));
		await browser.wait(bar("away"));
		await pause(400);
		assert.equal(await browser.evaluate(`document.querySelector("[data-coding-drawer]")`), null);

		// To another app, where it is there as ever, and Back leads to the chat.
		await up();
		await press(app(TUTOR));
		await browser.wait(`${bar("here")} && location.search.includes("${TUTOR}")`);
		await browser.evaluate("history.back()");
		await shows(page, made.asks);
		await browser.wait(bar("away"));
		await browser.click(app(StudioHome));
		await isHome(page);
		assert.equal(await browser.evaluate(bar("here")), true);

		// With words left in the box there is no row, and so the bar is there.
		await browser.click(app(CodingApp));
		await browser.wait(bar("away"));
		await write(page);
		await browser.type(FIELD, "Half a word");
		assert.equal(await browser.evaluate(bar("away")), true, "not while one writes");
		await browser.evaluate("document.activeElement.blur()");
		await browser.wait(bar("here"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("is no matter of a desktop's", { skip: BROWSER_SKIP }, async () => {
	const { page } = await open(DESKTOP);
	const { browser } = page;
	try {
		await browser.wait(`document.querySelector("[data-transcript]").textContent.includes("merchant id")`);
		assert.equal(await browser.evaluate(`${bar("here")} && document.querySelector("${WAY}") === null`), true);
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

run();
