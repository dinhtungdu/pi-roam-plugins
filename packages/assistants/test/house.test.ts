// Alfred on a real server with a real session worker: his house is made once, he may act everywhere, keeps his memory, knows
// what the person looks at, and waits for a yes before he deletes.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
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
import { ALFRED } from "../alfred.ts";
import { MyAssistants } from "../contract.ts";
import { Houses } from "../store.ts";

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
		"That one.",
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

const call = () =>
	as(
		async (ctx) => (await (await ctx.get(MyAssistants, {})).call({ character: ALFRED.id }, ctx)).session as SessionId,
	);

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
		assert.equal(there.info.value.name, ALFRED.name);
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

it("keeps his memory where the person reads it", async () => {
	const session = await call();
	await say(session, "I like tea.");
	const all = await heard(session, "Noted.");
	assert.match(all, /You are Alfred/);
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

it("is told nothing of the page behind the person's back: what is open comes as a chip in their message", async () => {
	const session = await call();
	await say(session, "What is this thread?");
	const all = await heard(session, "That one.");
	assert.doesNotMatch(all, /has this page open|looking_at/);
	assert.match(all, /A chip in their message is what they have open/);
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

it("comes back from the Archive when he is called", async () => {
	const session = await call();
	const archived = (to: boolean) =>
		as(async (ctx) => {
			const above = withTicks(await ctx.get(Workspace, { workspace: pi }), "move")!;
			await above.archiveWorkspace({ workspace: at(session), archived: to }, ctx);
		});
	await archived(true);
	assert.equal(await call(), session);
	await as(async (ctx) =>
		assert.equal((await ctx.get(Workspace, { workspace: at(session) })).info.value.name, ALFRED.name),
	);
	await say(session, "Are you there?");
	assert.match(await heard(session, "Are you there?"), /Gone\./);
});

it("takes what a phone shares, files too, as the person's message with a chip for each file", async () => {
	const session = await call();
	const origin = `http://127.0.0.1:${t.port}`;
	const headers = { authorization: `Bearer ${t.token(owner)}`, origin, "content-type": "application/json" };
	const post = (path: string, body: unknown) =>
		fetch(`${origin}/x/tung.assistants/share${path}`, { method: "POST", headers, body: JSON.stringify(body) });
	const attached = (await (await post("/attach", { name: "memo.m4a" })).json()) as {
		url: string;
		file: { path: string };
	};
	const bytes = new Uint8Array([0, 1, 2, 250, 251, 252]);
	const put = await fetch(new URL(attached.url, origin), {
		method: "PUT",
		headers: { origin, authorization: headers.authorization },
		body: bytes,
	});
	assert.equal(put.status, 200);
	assert.deepEqual(new Uint8Array(await readFile(attached.file.path)), bytes);
	assert.equal((await post("", { text: "Listen to this", files: [attached.file] })).status, 200);
	const all = await heard(session, "Listen to this");
	assert.match(all, /"label":"memo\.m4a"/);
	assert.equal((await post("", { text: " ", files: [] })).status, 400);
});

it("moves back into the session that is his, where nothing here says so any more", async () => {
	const session = await call();
	await t.host.root(async (ctx) => {
		const houses = await ctx.get(Houses, {});
		const [row] = (await houses.rows.all.page({}, 1, ctx)).items;
		await houses.put({ ...row!, session: "gone" as SessionId, ready: false }, ctx);
	}, context);
	assert.equal(await call(), session);
});

it("leaves nothing of the plugin's in his session but his memory", async () => {
	const session = await call();
	await as(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: at(session), kind: "" as KindName, from: "here" });
		const { rows } = await until(list, ({ rows }) => rows.length > 0, within("what is in it", ctx));
		assert.deepEqual(
			rows.filter(({ fixed }) => !fixed).map(({ kind }) => kind),
			[InstructionsKind.name],
		);
	});
});
