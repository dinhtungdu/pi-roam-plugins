// What an assistant is called with, for every sort of screen: a chip for it in his message box, once. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, withTicks } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { MyAssistants } from "../contract.ts";

it("is called with a chip of every screen", { skip: BROWSER_SKIP, timeout: 45_000 }, async () => {
	const plugins = [fileURLToPath(new URL("../", import.meta.url)), TEST_MODEL_PROVIDER];
	const page = await openPage({ plugins, as: owner, viewport: PHONE }, context);
	const { browser, server } = page;
	try {
		const by = { kind: "person", person: page.as.person } as const;
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: [] }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" as const };
		const defaults = await until(
			(await server.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
			(id) => id !== "",
			within("Pi's defaults", context),
		);
		await (await server.client(page.as, context)).root(async (ctx) => {
			const thing = ids.thing(defaults, SessionDefaultsKind);
			const ref = await ctx.get(SessionDefaultsKind.contract, { workspace: pi, thing });
			await withTicks(ref, "edit")!.setFields({ model }, ctx);
			return (await ctx.get(MyAssistants, {})).call({ character: "alfred" }, ctx);
		}, context);
		const { shop, board } = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const input = { workspace: pi, name: "The shop", input: { model }, by };
			const { workspace } = await makeWorkspace(things, SessionWorkspace, input, ctx);
			const made = await makeThing(things, BoardKind, { workspace, name: "Floor plan", input: {}, by }, ctx);
			return { shop: workspace, board: made.thing };
		}, context);
		/** What his message box holds once he is called on `address`: a chip for what is on screen. */
		const told = async (address: string, right: RegExp, again = false) => {
			await page.open(address);
			await browser.wait(`document.querySelector("[data-assistant]") !== null`);
			await browser.click("[data-assistant]");
			const box = "[data-assistant-panel] [data-message]";
			await browser.wait(
				`${JSON.stringify(right.source)}.length > 0 && new RegExp(${JSON.stringify(right.source)}).test(document.querySelector("${box}")?.innerText ?? "")`,
			);
			if (again) {
				// Called again on the same screen: no second chip of it.
				const chips = `document.querySelectorAll("${box} [data-chip-id]").length`;
				const before = await browser.evaluate<number>(chips);
				await browser.click("[data-assistant-close]");
				await browser.wait(`document.querySelector("[data-assistant]")?.getAttribute("aria-expanded") === "false"`);
				await new Promise((resolve) => setTimeout(resolve, 400));
				await browser.click("[data-assistant]");
				await browser.wait(`document.querySelector("[data-assistant]")?.getAttribute("aria-expanded") === "true"`);
				await new Promise((resolve) => setTimeout(resolve, 500));
				assert.equal(await browser.evaluate<number>(chips), before);
			}
			await page.open("/");
		};
		const app = `?app=${CodingApp}`;
		await told(`/at/w/${shop}${app}`, /The shop/, true);
		// Words typed beside the session's chip stay; called on the board, its chip takes the session's place.
		await page.open(`/at/w/${shop}${app}`);
		await browser.click("[data-assistant]");
		const box = "[data-assistant-panel] [data-message]";
		await browser.wait(`document.querySelector("${box}")?.innerText.includes("The shop")`);
		await browser.type(box, "what about this");
		await page.open("/");
		await told(`/w/${pi}/${shop}/-/~thing/${board}${app}`, /Floor plan/);
		await page.open(`/w/${pi}/${shop}/-/~thing/${board}${app}`);
		await browser.click("[data-assistant]");
		await browser.wait(`document.querySelector("${box}")?.innerText.includes("Floor plan")`);
		const now = await browser.evaluate<string>(`document.querySelector("${box}").innerText`);
		assert.match(now, /what about this/);
		assert.doesNotMatch(now, /The shop/);
		assert.equal(await browser.evaluate<number>(`document.querySelectorAll("${box} [data-chip-id]").length`), 1);
		await page.open("/");
		await told("/?app=pi.chrome.plugins", /Plugins/);
	} finally {
		await page.close(context);
	}
});
