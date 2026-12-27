// The tutor's tools on a session's worker: make a topic, read where it stands, plan its skills, record answers, end the
// diagnostic, keep notes. Each opens the topic for its call, as the session's agents.
import {
	agentTool,
	arr,
	bool,
	defineFacet,
	int,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Answer, Outcome, Recorded, type Topic, TopicId, TopicKind } from "./contract.ts";
import { dueSkills, nextSkill, progressOf, stageOf } from "./rules.ts";
import { TEACHING } from "./teaching.ts";

const TOPIC_FROM = `\`topic\` from the learner's message, ${agentTool(Workspace.name, "things")} or a make's answer`;

/** How many of the latest answers `read` gives. */
const RECENT = 10;

const Stage = oneOf("new", "diagnostic", "learning", "assessment", "mastered");

/** Where a topic stands, as the tutor needs it to choose the next question. */
const Standing = obj({
	stage: Stage,
	progress: int(),
	target: int(),
	skills: arr(obj({ name: str(), level: int(), due: bool(), assessed: bool(), answers: int() })),
	due: arr(str()),
	/** The skill to go on with, which the learner's page shows; `""` once all are at the target. */
	next: str(),
});

function standing(topic: Topic, log: readonly Answer[]): Static<typeof Standing> {
	const due = dueSkills(topic, Date.now()).map((skill) => skill.name);
	return {
		stage: stageOf(topic),
		progress: progressOf(topic),
		target: topic.target,
		skills: topic.skills.map(({ name, level, assessed, answers }) => ({
			name,
			level,
			due: due.includes(name),
			assessed,
			answers,
		})),
		due,
		next: nextSkill(topic, log)?.name ?? "",
	};
}

export default defineFacet((_host, self) => {
	thingTools(self, TopicKind, {
		description: "Topics someone is learning with a tutor: skills with levels, graded answers and reviews due.",
		tools: ({ here }) => [make(here), read(), plan(), record(), place(), note(), ask()],
	});
});

function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			`Makes a topic to learn in your session, or in a place (${WORKSPACE_FROM}). \`goal\`: what the learner wants from ` +
			`it; \`full\`: aim for level 5, not 4. Answers \`{ topic }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: str({ min: 1, max: 200 }),
			goal: opt(str({ max: 2_000 })),
			full: opt(bool()),
		}),
		structuredOutputSchema: obj({ topic: TopicId }),
		execute: async ({ workspace, name, ...input }, _api, context) =>
			answered({
				topic: await chord((ctx) => makeAsAgents(here, workspace, TopicKind, { name, input }, ctx), context),
			}),
	});
}

function read() {
	return defineTool({
		name: "read",
		description: `Reads a topic (${TOPIC_FROM}): how to teach it, its stage, skills, reviews due, goal, your notes and the ${RECENT} latest answers.`,
		parameters: obj({ topic: TopicId }),
		structuredOutputSchema: obj({
			howToTeach: str(),
			standing: Standing,
			goal: str(),
			notes: str(),
			recent: arr(Answer),
		}),
		replay: "safe",
		execute: async ({ topic }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const held = await getThingWith(TopicKind, topic, "read", ctx);
					const now = held.topic.value;
					return {
						howToTeach: TEACHING,
						standing: standing(now, held.log.value),
						goal: now.goal,
						notes: now.notes,
						recent: held.log.value.slice(-RECENT),
					};
				}, context),
			),
	});
}

function plan() {
	return defineTool({
		name: "plan",
		description:
			`Sets a topic's skills in teaching order, 1 to 12 names (${TOPIC_FROM}). A name kept keeps its progress; a skill ` +
			"with answers can't be dropped.",
		parameters: obj({ topic: TopicId, skills: arr(str({ min: 1, max: 120 }), { min: 1, max: 12 }) }),
		structuredOutputSchema: obj({ planned: int() }),
		execute: async ({ topic, skills }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					await (await getThingWith(TopicKind, topic, "teach", ctx)).plan({ skills }, ctx);
					return { planned: skills.length };
				}, context),
			),
	});
}

function record() {
	return defineTool({
		name: "record",
		description:
			`Records the learner's graded answer to one question (${TOPIC_FROM}) and answers the skill's level before and ` +
			"after (`from`, `to`). `tests`: the level the question tests, 1 to 5. `help`: what came before the answer. " +
			"`edge`, `explained`: for level 5. `integrative`: an assessment problem needing several skills. An answer that " +
			"shows several skills is recorded once for each.",
		parameters: obj({ topic: TopicId, answer: Recorded }),
		structuredOutputSchema: Outcome,
		execute: async ({ topic, answer }, _api, context) =>
			answered(
				await chord(
					async (ctx) => (await getThingWith(TopicKind, topic, "teach", ctx)).record(answer, ctx),
					context,
				),
			),
	});
}

function place() {
	return defineTool({
		name: "place",
		description: `Ends a topic's diagnostic, after at least 3 recorded answers (${TOPIC_FROM}).`,
		parameters: obj({ topic: TopicId }),
		structuredOutputSchema: obj({ placed: bool() }),
		execute: async ({ topic }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					await (await getThingWith(TopicKind, topic, "teach", ctx)).place(ctx);
					return { placed: true };
				}, context),
			),
	});
}

function note() {
	return defineTool({
		name: "note",
		description: `Replaces your notes on a topic for your next session, up to 8000 characters (${TOPIC_FROM}).`,
		parameters: obj({ topic: TopicId, notes: str({ max: 8_000 }) }),
		structuredOutputSchema: obj({ saved: bool() }),
		execute: async ({ topic, notes }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					await (await getThingWith(TopicKind, topic, "teach", ctx)).note({ notes }, ctx);
					return { saved: true };
				}, context),
			),
	});
}

function ask() {
	return defineTool({
		name: "ask",
		description:
			`For the note's keeper only: says where a topic's note is and which question is open in it, once it is written there (${TOPIC_FROM}): the ` +
			"learner's answer under it then reaches you as a message. `note`: the note's full path. `question`: word for word " +
			'as its callout has it, "" for none.',
		parameters: obj({
			topic: TopicId,
			note: str({ min: 1, max: 4_000 }),
			question: str({ max: 4_000 }),
		}),
		structuredOutputSchema: obj({ waiting: bool() }),
		execute: async ({ topic, note: path, question }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					await (await getThingWith(TopicKind, topic, "teach", ctx)).ask({ note: path, question }, ctx);
					return { waiting: question !== "" };
				}, context),
			),
	});
}
