// What a run did, as a person meets it in a chat, on a desktop and a phone.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TITLES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const LINE = `getComputedStyle(document.querySelector("[data-titles-doing] [class*=ticker-module_viewport]") ?? document.body, "::before").content`;

it("says in a chat what a run of steps did, also after the page is opened again", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{ plugins: [ROOT, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.TITLES_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, 800));
		await browser.screenshot(join(process.env.TITLES_SHOTS, `${name}.png`));
	};
	try {
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
		const root = await browser.evaluate<WorkspaceId>(
			`document.querySelector("[data-coding-rail]").dataset.codingRail`,
		);
		// A request that holds no answer, as the line's, always gets the first text.
		const line = "1: Repeated the flaky guard test under load";
		const script = [line, callAnswer("bash", { command: "echo tried; exit 3" }), "It fails now and then."];
		await testModelProvider(server, { workspace: root, by: page.as, script }, context);
		const start = "[data-coding-start-composer]";
		await browser.wait(`document.querySelector("${start} [data-message]") !== null`);
		await browser.type(`${start} [data-message]`, "Hello");
		await browser.click(`${start} [data-composer-send]`);
		const session = "[data-coding-session]";
		await browser.wait(`document.querySelector("${session} [data-transcript-answer]") !== null`);
		await browser.type(`${session} [data-message]`, "Try the test");
		await browser.click(`${session} [data-composer-send]`);
		await browser.wait(says("It fails now and then."));
		await browser.wait(`${LINE}.includes("Repeated the flaky guard test under load")`);
		assert.equal(await browser.evaluate(LINE.replace("::before", "::after")), '" · 1 failed"');
		await shot("doing-desktop");
		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(`${LINE}.includes("Repeated the flaky guard test under load")`);
		await shot("doing-phone");
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	} finally {
		await page.close(context);
	}
});
