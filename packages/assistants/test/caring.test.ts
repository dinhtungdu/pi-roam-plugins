// Alfred looking after other sessions, on a real server with real session workers: he gives one a job, hears how it goes and sees it
// through; and does only what the person lets him.
import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	sleep,
	type ThingId,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	AgentConversation,
	AgentKind,
	SessionDefaultsKind,
	SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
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

const ROOT = fileURLToPath(new URL("../", import.meta.url));
let t: TestServer;
let owner: PagePerson;
let pi: WorkspaceId;

const as = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
	(await t.client(owner, context)).root(fn, context);
const at = (session: SessionId) => session as unknown as WorkspaceId;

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

/** A session beside him whose agent answers `script`; `broken`: its model is gone. */
const beside = async (name: string, script: readonly string[], broken = false) => {
	const provider = await testModelProvider(t, { workspace: pi, by: owner, name, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	return t.host.root(async (ctx) => {
		const by = { kind: "person", person: owner.person } as const;
		const args = { workspace: pi, name, input: { model }, by };
		const things = await ctx.get(Things, {});
		const { workspace } = await makeWorkspace(things, SessionWorkspace, args, ctx);
		if (broken) await things.remove({ thing: provider as unknown as ThingId }, ctx);
		return sessionOf(workspace);
	}, context);
};
const handOver = (session: SessionId, message: string) =>
	callAnswer("codemode", {
		code: `return await tools.tung__assistants__sessions__hand_over({ session: "${session}", message: ${JSON.stringify(message)} });`,
	});
const cares = () =>
	as(async (ctx) => (await until((await ctx.get(MyAssistants, {})).houses, (all) => all.length > 0, ctx))[0]!.cares);

/** Has new sessions answer `script`, his among them. */
const answers = async (script: readonly string[]) => {
	const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
	const defaults = await until(
		(await t.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
		(id) => id !== "",
		within("Pi's session defaults", context),
	);
	await as(async (ctx) => {
		const thing = ids.thing(defaults, SessionDefaultsKind);
		const ref = await ctx.get(SessionDefaultsKind.contract, { workspace: pi, thing });
		await withTicks(ref, "edit")!.setFields(
			{ model: { provider, model: ids.model("faux-1"), thinking: "off" } },
			ctx,
		);
	});
};
const letGo = (session: SessionId) =>
	callAnswer("codemode", {
		code: `return await tools.tung__assistants__sessions__let_go({ session: "${session}" });`,
	});

let [shop, mill, mine, quiet] = ["", "", "", ""] as SessionId[] as [SessionId, SessionId, SessionId, SessionId];

before(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const ask = callAnswer("codemode", {
		code: `return await tools.pi__things__workspace__ask({ question: "Which blue?", choices: ["Deep", "Sky"] });`,
	});
	shop = await beside("The shop", [
		ask,
		"I asked which blue.",
		"Painted, but the back is still grey.",
		"Now all of it is blue.",
	]);
	mill = await beside("The mill", ["Corn is ground.", "You are welcome."]);
	mine = await beside("The mine", ["Never."], true);
	quiet = await beside("Quiet", ["Hm."]);
	const send = `return await tools.pi__agent_to_agent__messages__send({ session: "${quiet}", message: "Hi" });`;
	// His own, in turn: he has one conversation for good, and so one model for all of this.
	await answers([
		handOver(shop, "Paint the sign blue."),
		"The shop is on it.",
		handOver(shop, "Deep blue."),
		"✓",
		handOver(shop, "The back too."),
		"✓",
		letGo(shop),
		"The sign is deep blue, back and front.",
		handOver(mill, "Grind the corn."),
		"The mill is on it.",
		"All ground.",
		handOver(mine, "Dig."),
		"The mine is on it.",
		"The mine has fallen in.",
		callAnswer("codemode", { code: send }),
		"I may not write there.",
	]);
});

it("gives a session a job, hears how it goes, answers it, sends it back and lets it go", async () => {
	const session = await call();
	await say(session, "Have the sign painted.");
	const his = await heard(session, "back and front");
	assert.match(his, /which you look after, asks something/);
	assert.match(his, /Which blue\? \(Deep \/ Sky\)/);
	assert.match(his, /Painted, but the back is still grey/);
	assert.match(his, /sent it back 2 of 3 times/);
	const theirs = await heard(shop, "Now all of it is blue");
	assert.match(theirs, /"kind":"agent"[^}]*"name":"Alfred"/);
	assert.match(theirs, /This answers what you asked by a card/);
	assert.deepEqual(await cares(), []);
});

it("stays out of what a person says there", async () => {
	const session = await call();
	await say(session, "Have the corn ground.");
	await heard(session, "All ground.");
	assert.deepEqual(await cares(), [mill]);
	await say(mill, "Thanks!");
	await heard(mill, "You are welcome.");
	await sleep(1_500, context);
	assert.ok(!(await heard(session, "All ground.")).includes("You are welcome."));
});

it("hears that a session failed", async () => {
	const session = await call();
	await say(session, "Have them dig.");
	assert.match(await heard(session, "The mine has fallen in."), /stopped by an error/);
});

it("does nothing the person said never to", async () => {
	const session = await call();
	await as(async (ctx) =>
		(await ctx.get(MyAssistants, {})).allow({ character: ALFRED.id, ability: "write", say: "never" }, ctx),
	);
	await say(session, "Say hi to Quiet.");
	const all = await heard(session, "I may not write there.");
	assert.match(all, /doesn't let you do this: It writes in another session/);
	assert.match(all, /Write in another session, or stop it: never/);
});
