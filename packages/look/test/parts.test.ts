// The look finds its parts: each rule matches Elanor's and Pi's style sheets by name, so an update that renames one would
// quietly leave that part as it was. This reads the pages and fails instead. Skipped without PI_ROAM_BROWSER_TESTS=1.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { BROWSER_SKIP, DESKTOP, openPage, owner } from "@earendil-works/pi-roam/v1/testing";

const LOOK = fileURLToPath(new URL("../", import.meta.url));

it("reaches Pi's parts, in light and in dark", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage({ plugins: [LOOK], as: owner, viewport: DESKTOP, colorScheme: "light" }, context);
	const { browser } = page;
	const style = (selector: string, name: string) =>
		browser.evaluate<string>(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).${name}`);
	try {
		await page.open(`/?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-composer] [class*='composer-module_inputGroup']") !== null`);
		await browser.wait(`document.querySelector("[data-coding-rail]") !== null`);
		assert.match(await style("body", "fontFamily"), /Niphra Sans/, "one family");
		assert.equal(await style("[class*='composer-module_inputGroup']", "borderTopLeftRadius"), "26px");
		const light = await style("[data-coding-sidebar]", "backgroundColor");
		assert.notEqual(light, await style("[data-frame]", "backgroundColor"), "the sidebar is a panel");
		await browser.colorScheme("dark");
		await browser.wait(
			`getComputedStyle(document.querySelector("[data-coding-sidebar]")).backgroundColor !== "${light}"`,
		);

		await browser.click("[data-coding-pi-settings]");
		await browser.wait(`document.querySelector("ul[class*='_rows_list'] [class*='_rows_row']") !== null`);
		assert.equal(await style("ul[class*='_rows_list']", "borderTopLeftRadius"), "16px", "a list is a card");

		await page.open("/?app=pi.chrome.plugins");
		await browser.wait(`document.querySelector("[class*='switch-module_root']") !== null`);
		assert.equal(await style("[class*='switch-module_root']", "width"), "40px");
		assert.equal(await style("[class*='button-module_root'][data-hierarchy='secondary']", "boxShadow"), "none");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
