// Whoever may open a page has it as a file, and nobody else.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, person, testServer } from "@earendil-works/pi-roam/v1/testing";
import { PageAsFile } from "../contract.ts";

it("gives a page and a document as they are", async () => {
	const t = await testServer({ plugins: [fileURLToPath(new URL("../", import.meta.url))] }, context);
	try {
		const boss = await owner(t, context);
		const sam = await person(t, { name: "Sam" }, context);
		const by = { kind: "person", person: boss.person } as const;
		const { workspace, page, note } = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const one = await makeThing(
				things,
				WidgetKind,
				{ workspace: pi, name: "Plan: a/b", input: { html: "<p>nine" }, by },
				ctx,
			);
			const two = await makeThing(
				things,
				DocumentKind,
				{ workspace: pi, name: "Notes", input: { markdown: "# Hi" }, by },
				ctx,
			);
			return { workspace: pi, page: one.thing, note: two.thing };
		}, context);
		const bosses = await t.client(boss, context);
		const read = (thing: ThingId) =>
			bosses.root(async (ctx) => (await ctx.get(PageAsFile, { workspace, thing })).read({}, ctx), context);
		assert.deepEqual(await read(page), { name: "Plan- a-b.html", type: "text/html", text: "<p>nine" });
		assert.deepEqual(await read(note), { name: "Notes.md", type: "text/markdown", text: "# Hi" });
		const sams = await t.client(sam, context);
		await assert.rejects(
			sams.root(async (ctx) => (await ctx.get(PageAsFile, { workspace, thing: page })).read({}, ctx), context),
		);
	} finally {
		await t.close(context);
	}
});
