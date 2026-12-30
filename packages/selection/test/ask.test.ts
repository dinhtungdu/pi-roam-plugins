// Words selected in an answer, and Alfred asked about them: a desktop and a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; SELECTION_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const PLUGINS = ["../", "../../studio/", "../../assistants/", "../../dictation/"];
const HIS = "[data-assistant-panel] [data-message]";
const WAY = `[data-tung-selection][data-placed="true"] [data-tung-selection-way="ask"]`;

describe("Ask Alfred", { concurrency: 2 }, () => {
	for (const [name, viewport] of [
		["desktop", DESKTOP],
		["phone", PHONE],
	] as const)
		it(`takes the words into his popup: ${name}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
			const plugins = [...PLUGINS.map(at), TEST_MODEL_PROVIDER];
			const page = await openPage({ plugins, as: owner, viewport, colorScheme: "light" }, context);
			const { browser, server } = page;
			const shot = async (what: string) => {
				if (process.env.SELECTION_SHOTS === undefined) return;
				await new Promise((resolve) => setTimeout(resolve, 700));
				await browser.screenshot(join(process.env.SELECTION_SHOTS, `ask-${name}-${what}.png`));
			};
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
				const script = ["The door is painted **deep blue** now, and the sign is back."];
				const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				// Alfred's session is made with the model for new ones.
				const defaults = await until(
					(await server.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
					(id) => id !== "",
					within("Pi's defaults", context),
				);
				await (await server.client(page.as, context)).root(async (ctx) => {
					const at = { workspace: pi, thing: ids.thing(defaults, SessionDefaultsKind) };
					await withTicks(await ctx.get(SessionDefaultsKind.contract, at), "edit")!.setFields({ model }, ctx);
				}, context);
				const shop = await server.host.root(async (ctx) => {
					const input = { workspace: pi, name: "The shop", input: { model }, by };
					return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, input, ctx)).workspace;
				}, context);
				await page.open(`/at/w/${shop}?app=${CodingApp}`);
				const box = "[data-coding-session] [data-message]";
				await browser.wait(`document.querySelector("${box}") !== null`);
				if (name === "phone") await browser.evaluate(`document.querySelector("${box}").focus()`);
				await browser.type(box, "How is the front?");
				await browser.click("[data-coding-session] [data-composer-send]");
				await browser.wait(`document.querySelector("[data-transcript-answer-foot]") !== null`);
				const select = (within: string) =>
					browser.evaluate(
						`(() => { document.activeElement?.blur(); const range = document.createRange(); range.selectNodeContents(document.querySelector("${within} [data-transcript-markdown] p")); getSelection().removeAllRanges(); getSelection().addRange(range); })()`,
					);
				const said = `document.querySelector("${HIS}")?.innerText ?? ""`;
				const times = `(${said}).split("deep blue").length - 1`;
				// The first time his session is only made by it; the second he is open or was there before.
				for (const time of [1, 2]) {
					await select("[data-coding-session]");
					await browser.wait(`document.querySelector('${WAY}') !== null`);
					const menu = await browser.box("[data-tung-selection]");
					assert.ok(menu.x >= 0 && menu.x + menu.width <= viewport.width, `all of it is seen: ${menu.width}`);
					await shot(`${time}-menu`);
					await browser.click(WAY);
					await browser.wait(`${times} === ${time}`);
					await browser.wait(`document.querySelector("[data-tung-selection]") === null`);
					await shot(`${time}-asked`);
					if (name === "desktop") {
						// And the question is written right under them.
						await browser.wait(`document.activeElement === document.querySelector("${HIS}")`);
						await browser.call("Input.insertText", { text: `Why ${time}?` });
						await browser.wait(`(${said}).trim().endsWith("Why ${time}?")`);
						await shot(`${time}-written`);
					} else {
						await browser.click("[data-assistant-close]");
						await browser.wait(`document.querySelector("[data-assistant-panel]")?.checkVisibility() !== true`);
					}
				}
				assert.deepEqual(browser.errors, []);
			} finally {
				await page.close(context);
			}
		});
});
