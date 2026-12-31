// Everyone who may open a page comments on it as themselves, all see the same threads, and an agent is asked only by who may write to it
// and answers only where it was asked. Nobody else gets near.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, until, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { mentionPart, PartyMention } from "@earendil-works/pi-roam/v1/mentions";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner, person, testServer } from "@earendil-works/pi-roam/v1/testing";
import { AgentComments, type Anchor, ThingComments } from "../contract.ts";

const ANCHOR: Anchor = { kind: "words", quote: "nine", before: "", after: "", section: "", tag: "", path: "" };

it("lets each write as themselves", async () => {
	const t = await testServer(
		{ plugins: ["../", "../../page-bar/"].map((at) => fileURLToPath(new URL(at, import.meta.url))) },
		context,
	);
	try {
		const boss = await owner(t, context);
		const mo = await person(t, { name: "Mo" }, context);
		const stranger = await person(t, { name: "Sam" }, context);
		const by = { kind: "person", person: boss.person } as const;
		const at = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const { workspace } = await makeWorkspace(
				things,
				SessionWorkspace,
				{ workspace: pi, name: "Kiln", input: {}, by },
				ctx,
			);
			const { thing } = await makeThing(
				things,
				WidgetKind,
				{ workspace, name: "Plan", input: { html: "nine" }, by },
				ctx,
			);
			return { workspace, thing };
		}, context);
		const bosses = await t.client(boss, context);
		await bosses.root(async (ctx) => {
			const place = withTicks(await ctx.get(Workspace, { workspace: at.workspace }), "share");
			await place?.setRole({ party: { kind: "person", person: mo.person }, role: "viewer" }, ctx);
		}, context);
		const mos = await t.client(mo, context);
		const { thread } = await mos.root(
			async (ctx) => (await ctx.get(ThingComments, at)).start({ anchor: ANCHOR, parts: ["Is that right?"] }, ctx),
			context,
		);
		const seen = await bosses.root(async (ctx) => {
			const comments = await ctx.get(ThingComments, at);
			await comments.say({ thread, parts: ["Yes, Mo"] }, ctx);
			return until(comments.threads, (threads) => threads[0]?.messages.length === 2, ctx);
		}, context);
		assert.deepEqual(
			seen[0]?.messages.map(({ author }) => author.name),
			["Mo", boss.name ?? seen[0]?.messages[1]?.author.name],
		);
		const session = sessionOf(at.workspace);
		const pi = mentionPart(PartyMention, { kind: "agent", session }, "pi");
		await assert.rejects(
			mos.root(async (ctx) => (await ctx.get(ThingComments, at)).say({ thread, parts: [pi, " hm"] }, ctx), context),
			/may not write to that agent/,
		);
		const sams = await t.client(stranger, context);
		await assert.rejects(
			sams.root(async (ctx) => (await ctx.get(ThingComments, at)).say({ thread, parts: ["x"] }, ctx), context),
		);
		await assert.rejects(
			mos.root(
				async (ctx) => (await ctx.get(AgentComments, { session })).reply({ thread, text: "I am Pi" }, ctx),
				context,
			),
			/own agent/,
		);
	} finally {
		await t.close(context);
	}
});
