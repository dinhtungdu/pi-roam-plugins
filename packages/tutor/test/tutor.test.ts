// The tutor on a real server: its agent's tools through code mode, who may do what, and a study session from Continue.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	person,
	ROOT_CONVERSATION,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { OffAtFirst as Theirs } from "../../replies/contract.server.ts";
import { MyChoice, Replies } from "../../replies/contract.ts";
import { type TopicId, TopicKind, TutorSpace } from "../contract.ts";
import { NoteStore } from "../note-store.ts";
import { OffAtFirst } from "../sessions.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const REPLIES = fileURLToPath(new URL("../../replies/", import.meta.url));

let t: TestServer;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, REPLIES, TEST_MODEL_PROVIDER] }, context);
});
afterEach(() => t?.close(context));

const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> => t.host.root(fn, context);

it("tells Replies by the registry it declares", () => {
	assert.deepEqual(OffAtFirst, Theirs);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const [ours, theirs]: [Theirs, OffAtFirst] = [[], []];
	const _same: [OffAtFirst, Theirs] = [ours, theirs];
});

describe("the tutor's tools", () => {
	let h: TestHarness;
	beforeEach(async () => {
		h = await testHarness(t, { plugins: [ROOT] }, context);
	});
	afterEach(() => h?.close(context));

	/** Runs `code` as the agent's script; what it returned, as the model read it. */
	async function script(code: string): Promise<string> {
		h.respond([
			fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
			fauxAssistantMessage([fauxText("Done.")]),
		]);
		assert.equal((await h.ask("Go.", context)).status, "done");
		return h.results().at(-1)?.text ?? "";
	}

	it("plan, place and record, and the levels follow the answers", async () => {
		const text = await script(`
			const T = "tung__tutor__topic__";
			const { topic } = await tools[T + "make"]({ name: "Physics", goal: "Curiosity" });
			await tools[T + "plan"]({ topic, skills: ["Waves", "Spin"] });
			const answer = { skill: "Waves", purpose: "diagnostic", tests: 2, question: "Q", answer: "A", grade: "correct", help: "none", why: "W" };
			let refused = "";
			try { await tools[T + "place"]({ topic }); } catch (error) { refused = String(error); }
			for (let i = 0; i < 3; i++) await tools[T + "record"]({ topic, answer });
			await tools[T + "place"]({ topic });
			const practice = { ...answer, purpose: "practice", tests: 3 };
			await tools[T + "record"]({ topic, answer: practice });
			const outcome = await tools[T + "record"]({ topic, answer: practice });
			await tools[T + "note"]({ topic, notes: "Mixes up phase and amplitude." });
			return { refused, outcome, ...(await tools[T + "read"]({ topic })) };
		`);
		const read = JSON.parse(text.slice(text.indexOf("{")));
		assert.match(read.refused, /at least 3 answers/);
		assert.deepEqual(read.outcome, { from: 2, to: 3 });
		assert.equal(read.standing.stage, "learning");
		assert.equal(read.goal, "Curiosity");
		assert.equal(read.notes, "Mixes up phase and amplitude.");
		assert.equal(read.recent.length, 5);
	});
});

describe("a study session", () => {
	let owner: PagePerson;
	let space: WorkspaceId;
	let topic: TopicId;
	beforeEach(async () => {
		owner = await machineOwner(t, context);
		const by = { kind: "person", person: owner.person } as const;
		await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			({ workspace: space } = await makeWorkspace(
				things,
				TutorSpace,
				{ workspace: pi, name: "Tutor", input: {}, by },
				ctx,
			));
			({ thing: topic } = await makeThing(
				things,
				TopicKind,
				{ workspace: space, name: "Physics", input: { full: true }, by },
				ctx,
			));
		});
	});

	const asOwner = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		(await t.client(owner, context)).root(fn, context);
	const study = () =>
		asOwner(async (ctx) => {
			const held = await ctx.get(TopicKind.contract, { workspace: space, thing: topic });
			assert.equal(held.record, undefined, "people don't record answers");
			assert.equal((await until(held.topic!, () => true, within("the topic", ctx))).target, 5);
			return held.study!({}, ctx);
		});

	it("asks for a model when there is none to start with", async () => {
		await assert.rejects(study(), /no default model/);
	});

	it("starts below the tutor, its agent taught to teach, and is opened again the same day", async () => {
		// The session's own agent plans the topic, with the role a session below the tutor gives it.
		const plan = `await tools.tung__tutor__topic__plan({ topic: "${topic}", skills: ["Waves"] });`;
		const script = [callAnswer("codemode", { code: plan }), "What is a wave?"];
		const provider = await testModelProvider(t, { workspace: space, by: owner, script }, context);
		await asServer(async (ctx) => {
			await makeThing(
				await ctx.get(Things, {}),
				SessionDefaultsKind,
				{
					workspace: space,
					name: "Session defaults",
					input: {
						defaults: {
							model: { provider, model: ids.model("faux-1"), thinking: "off" },
							location: null,
							shared: true,
							opensWith: null,
						},
					},
					by: { kind: "person", person: owner.person },
				},
				ctx,
			);
		});
		const session = await study();
		await asServer(async (ctx) => {
			const control = await ctx.get(SessionControl, { session: sessionOf(session) });
			for (;;) {
				const { answers } = await control.answer({}, within("the first question", ctx));
				if (answers.length > 0) {
					assert.equal(answers[0]?.text, "What is a wave?");
					break;
				}
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
		});
		assert.equal(await study(), session);
		await asOwner(async (ctx) => {
			const held = await ctx.get(TopicKind.contract, { workspace: space, thing: topic });
			const planned = await until(held.topic!, (now) => now.skills.length > 0, within("the agent's plan", ctx));
			assert.equal(planned.skills[0]?.name, "Waves");
			// The teaching instructions come down to the session, where its agent's prompt takes them.
			const list = await ctx.get(ThingsList, { workspace: session, kind: InstructionsKind.name, from: "" });
			const { rows } = await until(list.list, (now) => now.rows.length > 0, within("the instructions", ctx));
			assert.ok(rows.some((row) => row.name === "How to tutor"));
		});

		// No replies are suggested in a lesson.
		const off = () =>
			asOwner(async (ctx) => {
				const { off } = await ctx.get(MyChoice, {});
				return [...(await until(off, (now) => now.length > 0, within("the lesson", ctx)))];
			});
		assert.deepEqual(await off(), [session]);
		await asOwner(async (ctx) => {
			const held = await ctx.get(Replies, { session: sessionOf(session), conversation: ROOT_CONVERSATION as never });
			assert.equal(await until(held.suggested!, () => true, within("the replies", ctx)), null);
		});

		// Somebody who may not open the lesson hears nothing of it; who may, does.
		const offOf = async (who: PagePerson) =>
			(await t.client(who, context)).root(async (ctx) => {
				const { off } = await ctx.get(MyChoice, {});
				return [...(await until(off, () => true, within("their choice", ctx)))];
			}, context);
		assert.deepEqual(await offOf(await person(t, { name: "Kim" }, context)), []);
		assert.deepEqual(await offOf(await person(t, { name: "Lee", in: [session], role: "viewer" }, context)), [
			session,
		]);
	});

	it("keeps notes for the owner alone, and hears of one from its keeper alone", async () => {
		const guest = await person(t, { name: "Kim", in: [space] }, context);
		const as = <T>(who: PiRoamPrincipal, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			t.host.root(fn, context, { principal: who });
		const at = { workspace: space, thing: topic };
		const kept = () =>
			asServer(async (ctx) => (await (await ctx.get(NoteStore, {})).linked.one.page({ topic }, 1, ctx)).items[0]);
		await as(guest, async (ctx) => (await ctx.get(TopicKind.contract, at)).keep!({}, ctx));
		assert.equal(await kept(), undefined);
		await asOwner(async (ctx) => (await ctx.get(TopicKind.contract, at)).keep!({}, ctx));
		assert.equal((await kept())?.person, owner.person);

		const folder = await mkdtemp(join(tmpdir(), "tutor-ask-"));
		const note = join(folder, "Diary.md");
		await writeFile(note, "> [!question] How was it?\n\nMine alone.\n");
		const by = { kind: "person", person: owner.person } as const;
		const [lesson, keeper] = await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const made = (name: string) =>
				makeWorkspace(things, SessionWorkspace, { workspace: space, name, input: { model: null }, by }, ctx);
			return [(await made("Lesson")).workspace, (await made("Notes")).workspace] as const;
		});
		await asServer(async (ctx) => (await ctx.get(NoteStore, {})).change({ topic, session: keeper }, ctx));
		const ask = (session: WorkspaceId) =>
			as({ kind: "worker", session: sessionOf(session) } as PiRoamPrincipal, async (ctx) =>
				(await ctx.get(TopicKind.contract, { workspace: session, thing: topic })).ask!(
					{ note, question: "How was it?" },
					ctx,
				),
			);
		await assert.rejects(ask(lesson), /only the note's keeper/);
		assert.equal((await kept())?.path, "");
		await ask(keeper);
		assert.equal((await kept())?.path, note);
		await rm(folder, { recursive: true });
	});
});
