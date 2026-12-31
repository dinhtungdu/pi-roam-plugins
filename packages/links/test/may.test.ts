// Only a person who may share makes something public: not one who may look or write, and never an agent.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, person, testServer } from "@earendil-works/pi-roam/v1/testing";
import { PublicLink } from "../contract.ts";

it("is for whoever may share there", async () => {
	const t = await testServer({ plugins: [fileURLToPath(new URL("../", import.meta.url))] }, context);
	try {
		const boss = await owner(t, context);
		const mo = await person(t, { name: "Mo" }, context);
		const at = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const by = { kind: "person", person: boss.person } as const;
			const { thing } = await makeThing(
				things,
				WidgetKind,
				{ workspace: pi, name: "Menu", input: { html: "x" }, by },
				ctx,
			);
			return { workspace: pi, thing };
		}, context);
		const bosses = await t.client(boss, context);
		await bosses.root(async (ctx) => {
			const place = withTicks(await ctx.get(Workspace, { workspace: at.workspace }), "share");
			assert.ok(place);
			await place.setRole({ party: { kind: "person", person: mo.person }, role: "editor" }, ctx);
			await (await ctx.get(PublicLink, at)).set({ on: true }, ctx);
		}, context);
		const mos = await t.client(mo, context);
		await assert.rejects(
			mos.root(async (ctx) => (await ctx.get(PublicLink, at)).set({ on: true }, ctx), context),
			/may share/,
		);
	} finally {
		await t.close(context);
	}
});
