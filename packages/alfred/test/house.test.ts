// Alfred on a real server with a real session worker: his house is made once, he may act everywhere, keeps his memory, knows
// what the person looks at, and waits for a yes before he deletes.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	type SessionId,
	sleep,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { callerKey, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView } from "@earendil-works/pi-roam/v1/web";
import { type AlfredId, AlfredKind, MyAlfred, NAME } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
let t: TestServer;
let owner: PagePerson;
let pi: WorkspaceId;
let doomed: string;

const as = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await t.client(owner, context)).root(fn, context);
const at = (session: SessionId) => session as unknown as WorkspaceId;

before(async () => {
	doomed = join(await mkdtemp(join(tmpdir(), "alfred-")), "doomed.txt");
	await writeFile(doomed, "x");
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const remember = `
		const rows = await tools.pi__things__workspace__things({ kind: "pi__prompt__instructions" });
		const mine = rows.find((row) => row.name === "What Alfred remembers");
		await tools.pi__prompt__instructions__write({ instructions: mine.thing, text: "He likes tea." });
		return "kept";`;
	const script = [
		callAnswer("codemode", { code: remember }),
		"Noted.",
		callAnswer("bash", { command: `rm ${doomed}` }),
		"Gone.",
	];
	const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
	const defaults = await until(
		(await t.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
		(id) => id !== "",
		within("Pi's session defaults", context),
	);
	await as(async (ctx) => {
		const ref = await ctx.get(SessionDefaultsKind.contract, {
			workspace: pi,
			thing: ids.thing(defaults, SessionDefaultsKind),
		});
		await withTicks(ref, "edit")!.setFields(
			{ model: { provider, model: ids.model("faux-1"), thinking: "off" } },
			ctx,
		);
	});
});
after(() => t?.close(context));

const call = () => as(async (ctx) => (await (await ctx.get(MyAlfred, {})).call({}, ctx)).session as SessionId);

const mainOf = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
	const things = await ctx.get(ThingsList, { workspace: at(session), kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: at(session), thing: idOf(AgentKind, row!)! });
	const conversation = (await until(agent.main, (key) => key !== null, within("the main one", ctx)))!;
	return ctx.get(AgentConversation, { session, conversation });
};
const say = (session: SessionId, text: string) =>
	as(async (ctx) => {
		const feed = withTicks(await mainOf(session, ctx), "send")!;
		await feed.submit({ parts: [text], whenBusy: "followUp", requestId: uuidv7() }, ctx);
	});
const heard = (session: SessionId, words: string) =>
	as(async (ctx) => {
		const feed = withTicks(await mainOf(session, ctx), "read")!;
		const all = (view: unknown) => JSON.stringify((view as ConversationView | null)?.entries ?? []);
		return all(await until(feed.view, (view) => all(view).includes(words), within(words, ctx)));
	});

it("has one house, called twice at once, and may act in all of Pi", async () => {
	const [one, two] = await Promise.all([call(), call()]);
	assert.equal(one, two);
	assert.equal(await call(), one);
	await as(async (ctx) => {
		const there = await ctx.get(Workspace, { workspace: at(one) });
		assert.equal(there.info.value.name, NAME);
		// What he may do there, by Pi's own word.
		const answer = await t.host.root(
			async (server) =>
				(await server.get(Things, {})).answerOf(
					{ workspace: pi, thing: pi, callerKey: callerKey({ kind: "worker", session: one }) },
					server,
				),
			context,
		);
		assert.ok(answer?.ticks.includes("share"), JSON.stringify(answer));
	});
});

it("keeps his memory where the person reads it, and is told what they look at", async () => {
	const session = await call();
	await as(async (ctx) => {
		const mine = await ctx.get(MyAlfred, {});
		const thing = (await until(mine.thing, (id) => id !== "", within("his thing", ctx))) as AlfredId;
		const ref = withTicks(await ctx.get(AlfredKind.contract, { workspace: at(session), thing }), "show")!;
		await ref.look({ looking: { address: "/w/x", title: "The shop", session: "", selected: "a blue door" } }, ctx);
	});
	await say(session, "I like tea.");
	const all = await heard(session, "Noted.");
	assert.match(all, /You are Alfred/);
	assert.match(all, /a blue door/);
	await as(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: at(session), kind: InstructionsKind.name, from: "here" });
		const [row] = (await until(things.list, (list) => list.rows.length > 0, within("his memory", ctx))).rows;
		const ref = await ctx.get(InstructionsKind.contract, {
			workspace: at(session),
			thing: idOf(InstructionsKind, row!)!,
		});
		assert.equal(withTicks(ref, "read")!.text.value, "He likes tea.");
	});
});

it("waits for a yes before he deletes", async () => {
	const session = await call();
	await say(session, "Throw it away.");
	const request = await as(async (ctx) => {
		const inbox = await ctx.get(RequestInbox, {});
		for (;;) {
			const { rows } = await inbox.actionablePage({ limit: 5 }, ctx);
			if (rows[0] !== undefined) return rows[0].request;
			await sleep(50, ctx);
		}
	});
	assert.ok(existsSync(doomed));
	await as(async (ctx) => (await ctx.get(Request, { request })).answer!({ answer: { allow: true } }, ctx));
	await heard(session, "Gone.");
	assert.ok(!existsSync(doomed));
});
