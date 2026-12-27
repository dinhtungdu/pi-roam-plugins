// How answers become levels, reviews and mastery.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Recorded, Skill, Topic } from "../contract.ts";
import {
	answered,
	dueSkills,
	emptyTopic,
	nextSkill,
	placed,
	planned,
	progressOf,
	RuleError,
	stageOf,
} from "../rules.ts";

const DAY = 86_400_000;

const given = (over: Partial<Recorded> = {}): Recorded => ({
	skill: "Waves",
	purpose: "practice",
	tests: 5,
	question: "Q",
	answer: "A",
	grade: "correct",
	help: "none",
	why: "Because.",
	...over,
});

/** A placed topic whose one skill is as given. */
const at = (skill: Partial<Skill> = {}): Topic => {
	const topic = planned(emptyTopic(), ["Waves"]);
	return { ...topic, placed: true, skills: topic.skills.map((one) => ({ ...one, ...skill })) };
};
const after = (topic: Topic, answers: readonly Partial<Recorded>[], now = 0): Topic =>
	answers.reduce<Topic>((so, over) => answered(so, given(over), now).topic, topic);
const level = (topic: Topic) => topic.skills[0]?.level;

describe("levels", () => {
	it("rise after two correct answers, one of them unaided", () => {
		assert.equal(level(after(at(), [{}])), 0);
		assert.equal(level(after(at(), [{}, {}])), 1);
		assert.equal(level(after(at(), [{ help: "hint" }, { help: "hint" }])), 0);
		assert.equal(level(after(at(), [{ help: "hint" }, { help: "hint" }, {}])), 1);
	});
	it("ignore what was just told, half right, or no harder than the level", () => {
		const two = at({ level: 2 });
		assert.equal(level(after(two, [{ help: "told" }, { help: "told" }, {}])), 2);
		assert.equal(level(after(two, [{ grade: "partial" }, {}])), 2);
		assert.equal(level(after(two, [{ tests: 2 }, { tests: 2 }, { tests: 2 }])), 2);
	});
	it("start the count again after a wrong answer", () => {
		assert.equal(level(after(at(), [{}, { grade: "wrong" }, {}])), 0);
	});
	it("reach 4 only unaided, and 5 only with an edge case and an explanation", () => {
		assert.equal(level(after(at({ level: 3 }), [{ help: "hint" }, {}])), 3);
		assert.equal(level(after(at({ level: 3 }), [{}, {}])), 4);
		assert.equal(level(after(at({ level: 4 }), [{}, {}, { edge: true }])), 4);
		assert.equal(level(after(at({ level: 4 }), [{ explained: true }, { edge: true }])), 5);
	});
});

describe("the diagnostic", () => {
	const topic = planned(emptyTopic(), ["Waves", "Spin"]);
	const diagnostic = { purpose: "diagnostic" } as const;
	it("places a skill by its best answer, never above 3", () => {
		assert.equal(level(after(topic, [{ ...diagnostic, tests: 2 }])), 2);
		assert.equal(level(after(topic, [{ ...diagnostic, tests: 5 }])), 3);
		assert.equal(level(after(topic, [{ ...diagnostic, tests: 2, grade: "partial" }])), 1);
		assert.equal(level(after(topic, [{ ...diagnostic, grade: "wrong" }])), 0);
	});
	it("takes three answers, and nothing else is recorded before it ends", () => {
		assert.throws(() => placed(topic, 2), RuleError);
		assert.equal(stageOf(placed(topic, 3)), "learning");
		assert.throws(() => answered(topic, given(), 0), RuleError);
		assert.throws(() => answered(placed(topic, 3), given(diagnostic), 0), RuleError);
	});
});

describe("reviews", () => {
	const review = { purpose: "review" } as const;
	it("start a day after level 3 and move out when passed on time", () => {
		const three = after(at({ level: 2 }), [{}, {}]);
		assert.equal(three.skills[0]?.dueAt, DAY);
		assert.equal(dueSkills(three, DAY - 1).length, 0);
		assert.equal(dueSkills(three, DAY).length, 1);
		assert.equal(after(three, [review], DAY).skills[0]?.dueAt, DAY + 3 * DAY);
		assert.equal(after(three, [review], DAY / 2).skills[0]?.dueAt, DAY, "an early one doesn't");
	});
	it("lower the level when failed", () => {
		const failed = after(at({ level: 4, reviews: 3, dueAt: 0 }), [{ ...review, grade: "wrong" }], DAY);
		assert.deepEqual([level(failed), failed.skills[0]?.reviews, failed.skills[0]?.dueAt], [3, 0, 2 * DAY]);
	});
});

describe("mastery", () => {
	const exam = { purpose: "assessment" } as const;
	it("takes every skill passed at the target, and an integrative problem", () => {
		assert.throws(() => answered(at({ level: 3 }), given(exam), 0), RuleError);
		const ready = at({ level: 4 });
		assert.equal(stageOf(ready), "assessment");
		assert.equal(stageOf(after(ready, [exam])), "assessment");
		assert.equal(stageOf(after(ready, [{ ...exam, help: "hint", integrative: true }])), "assessment");
		assert.equal(stageOf(after(ready, [{ ...exam, integrative: true }])), "mastered");
		assert.equal(stageOf(after(ready, [{ ...exam, grade: "wrong" }])), "learning");
	});
});

describe("the plan", () => {
	it("keeps progress by name and never drops a skill with answers", () => {
		const topic = after(at(), [{}, {}]);
		assert.deepEqual(
			planned(topic, ["Spin", "waves"]).skills.map((skill) => skill.level),
			[0, 1],
		);
		assert.throws(() => planned(topic, ["Spin"]), RuleError);
		assert.throws(() => planned(topic, ["Waves", "waves "]), RuleError);
	});
	it("counts progress toward the target", () => {
		assert.equal(progressOf(emptyTopic()), 0);
		assert.equal(progressOf(at({ level: 2 })), 50);
		assert.equal(progressOf(at({ level: 5 })), 100);
	});
});

describe("the skill to go on with", () => {
	const names = ["Processes", "Pipes", "Signals"];
	const topic = (...levels: number[]): Topic => {
		const made = planned(emptyTopic(), names);
		return { ...made, placed: true, skills: made.skills.map((skill, at) => ({ ...skill, level: levels[at] ?? 0 })) };
	};
	const asked = (skill: string) => [answered(topic(0, 0, 0), given({ skill }), 0).answer];
	const next = (at: Topic, last?: string) => nextSkill(at, last === undefined ? [] : asked(last))?.name;
	it("is the one asked about last, while it is being learned", () => {
		assert.equal(next(topic(1, 0, 1), "Signals"), "Signals");
		assert.equal(next(topic(1, 0, 3), "Signals"), "Processes");
	});
	it("is else the first that is, and only then one its reviews bring on", () => {
		assert.equal(next(topic(3, 0, 1)), "Pipes");
		assert.equal(next(topic(4, 3, 3)), "Pipes");
		assert.equal(next(topic(4, 4, 4)), undefined);
	});
});
