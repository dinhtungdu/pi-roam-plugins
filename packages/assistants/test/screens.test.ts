// What an assistant is told of the screen he is called on, for every sort of screen. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type SessionId, until, withTicks } from "@earendil-works/pi-roam/v1";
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
import { Houses } from "../store.ts";

it("is told of every screen", { skip: BROWSER_SKIP, timeout: 45_000 }, async () => {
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
		const { session } = await (await server.client(page.as, context)).root(async (ctx) => {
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
		const told = async (address: string, right: RegExp) => {
			await page.open(address);
			await browser.wait(`document.querySelector("[data-assistant]") !== null`);
			await browser.click("[data-assistant]");
			let title = "";
			for (let time = 0; time < 50; time++) {
				title = await server.host.root(
					async (ctx) =>
						(await (await ctx.get(Houses, {})).lookings.at.page({ session: session as SessionId }, 1, ctx))
							.items[0]?.title ?? "",
					context,
				);
				if (right.test(title)) break;
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
			assert.match(title, right);
		};
		const app = `?app=${CodingApp}`;
		await told(`/at/w/${shop}${app}`, /^in Session "The shop", in the app "Coding"$/);
		await told(
			`/w/${pi}/${shop}/-/~thing/${board}${app}`,
			/"Floor plan" \(pi\.canvas\.board\), in Session "The shop"/,
		);
		await told(`/w/${pi}/${shop}/-/~side/pi.vcs.changes${app}`, /the pane ".+" in front, in Session "The shop"/);
		await told(`/-/~inbox${app}`, /^the Inbox, in the app "Coding"$/);
		await told("/?app=pi.chrome.plugins", /^in the app "Plugins"$/);
	} finally {
		await page.close(context);
	}
});
