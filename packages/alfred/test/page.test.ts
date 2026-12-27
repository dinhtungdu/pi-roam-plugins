// Alfred as the person meets him, beside our other plugins: called from a session with words selected, asked something, and
// writing into that session under his own name. A desktop and a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; ALFRED_SHOTS=<folder> keeps screenshots.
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
	callAnswer,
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
const BESIDE = ["../../studio/", "../../notify/", "../../replies/", "../../coordinator/", "../../tutor/"];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("Alfred", { concurrency: 3 }, () => {
	for (const [name, viewport, others] of [
		["desktop", DESKTOP, BESIDE],
		["phone", PHONE, BESIDE],
		["alone", DESKTOP, []],
	] as const)
		it(`is a press away: ${name}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
			const page = await openPage(
				{
					plugins: [at("../"), ...others.map(at), TEST_MODEL_PROVIDER],
					as: owner,
					viewport,
					colorScheme: name === "phone" ? "dark" : "light",
				},
				context,
			);
			const { browser, server } = page;
			const shot = async (what: string) => {
				if (process.env.ALFRED_SHOTS === undefined) return;
				await pause(700);
				await browser.screenshot(join(process.env.ALFRED_SHOTS, `${name}-${what}.png`));
			};
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
				const model = async (called: string, script: readonly string[]) => ({
					provider: await testModelProvider(server, { workspace: pi, by: page.as, name: called, script }, context),
					model: ids.model("faux-1"),
					thinking: "off" as const,
				});
				const shops = await model("Shop", ["The door is painted **deep blue** now, and the sign is back."]);
				const shop = await server.host.root(async (ctx) => {
					const input = { workspace: pi, name: "The shop", input: { model: shops }, by };
					return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, input, ctx)).workspace;
				}, context);
				const tell = `return await tools.pi__agent_to_agent__messages__send({ session: "${shop}", message: "Tung would like the sign in the same blue as the door." });`;
				const his = await model("His", [
					"Deep blue, as of this morning. The sign is back up too.",
					callAnswer("codemode", { code: tell }),
					"Done: The shop knows.",
				]);
				const defaults = await until(
					(await server.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
					(id) => id !== "",
					within("Pi's defaults", context),
				);
				await (await server.client(page.as, context)).root(async (ctx) => {
					const thing = ids.thing(defaults, SessionDefaultsKind);
					const ref = await ctx.get(SessionDefaultsKind.contract, { workspace: pi, thing });
					await withTicks(ref, "edit")!.setFields({ model: his }, ctx);
				}, context);

				await page.open(`/at/w/${shop}?app=${CodingApp}`);
				const shopBox = "[data-coding-session] [data-message]";
				await browser.wait(`document.querySelector('${shopBox}, [data-studio-chat]') !== null`);
				if (
					name === "phone" &&
					(await browser.evaluate(`document.querySelector("[data-studio-chat='rest']") !== null`))
				)
					await browser.evaluate(`document.querySelector("${shopBox}").focus()`);
				await browser.type(shopBox, "How is the front?");
				await browser.click("[data-coding-session] [data-composer-send]");
				await browser.wait(`document.body.textContent.includes("deep blue")`);
				await browser.wait(`document.querySelector("[data-alfred]") !== null`);
				await shot("1-page");
				await browser.click("[data-alfred]");
				const box = "[data-alfred-panel] [data-message]";
				await browser.wait(`document.querySelector("${box}") !== null`);
				await shot("2-called");
				if (name !== "phone") await browser.wait(`document.activeElement?.closest("[data-alfred-panel]") !== null`);
				else await browser.evaluate(`document.querySelector("${box}").focus()`);
				await browser.type(box, "What colour is it?");
				await browser.click("[data-alfred-panel] [data-composer-send]");
				await browser.wait(
					`document.querySelector("[data-alfred-panel]").textContent.includes("as of this morning")`,
				);
				await shot("3-answered");
				if (name === "phone") await browser.evaluate(`document.querySelector("${box}").focus()`);
				await browser.type(box, "Have the sign match.");
				await browser.click("[data-alfred-panel] [data-composer-send]");
				await browser.wait(`document.querySelector("[data-alfred-panel]").textContent.includes("The shop knows")`);
				if (name === "phone") await browser.evaluate("history.back()");
				else await browser.click("[data-alfred-close]");
				await browser.wait(`document.querySelector("[data-alfred-panel]") === null`);
				const said = `[...document.querySelectorAll("[data-coding-session] [data-transcript-sender='agent']")].at(-1)`;
				await browser.wait(`${said}?.textContent.includes("Alfred") === true`);
				if (others.length > 0)
					assert.ok(
						await browser.evaluate(`${said}.querySelector("[data-alfred-face]") !== null`),
						"his own face",
					);
				await shot("4-in-the-shop");
				assert.deepEqual(await browser.evaluate(`document.documentElement.scrollWidth > innerWidth`), false);
				await browser.click("[data-alfred]");
				await browser.wait(`document.querySelector("[data-alfred-memory]") !== null`);
				await browser.click("[data-alfred-memory]");
				await browser.wait(
					`document.querySelector("[data-alfred-panel]") === null && [...document.querySelectorAll("textarea, [contenteditable], main")].some((each) => (each.value ?? each.textContent).includes("Nothing yet."))`,
				);
				await shot("6-memory");
				if (others.length > 0) {
					await page.open("/");
					await pause(1_500);
					await shot("5-home");
				}
			} catch (error) {
				await shot("failed");
				throw error;
			} finally {
				await page.close(context);
			}
		});
});
