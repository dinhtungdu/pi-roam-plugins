// How answers become levels, reviews and mastery. Pure: no clock, no storage. The tutor's model grades single answers;
// everything that follows from the grades is worked out here, so a generous model can't just hand out levels.
import type { Answer, Recorded, Skill, Topic } from "./contract.ts";

const DAY = 86_400_000;

/** Days until the next review, by how many were passed in a row. */
export const INTERVALS = [1, 3, 7, 16, 35, 90] as const;

/** The level reviews start at. */
const REVIEWED_FROM = 3;

/** The highest level the diagnostic alone can place a skill at. */
const PLACED_AT_MOST = 3;

/** The fewest answers a diagnostic takes. */
export const DIAGNOSTIC_MIN = 3;

/** How many answers a topic keeps: the newest. */
export const LOG_MAX = 200;

/** Where a topic is on its way. */
export type Stage = "new" | "diagnostic" | "learning" | "assessment" | "mastered";

/** A refusal in words the tutor can act on. */
export class RuleError extends Error {}

export function emptyTopic(goal = "", target = 4): Topic {
	return { goal, target, skills: [], placed: false, integrated: false, notes: "" };
}

export function stageOf(topic: Topic): Stage {
	if (topic.skills.length === 0) return "new";
	if (!topic.placed) return "diagnostic";
	if (topic.skills.some((skill) => skill.level < topic.target)) return "learning";
	return topic.integrated && topic.skills.every((skill) => skill.assessed) ? "mastered" : "assessment";
}

/** How far the skills are toward the target, 0 to 100. */
export function progressOf(topic: Topic): number {
	if (topic.skills.length === 0) return 0;
	const reached = topic.skills.reduce((sum, skill) => sum + Math.min(skill.level, topic.target), 0);
	return Math.round((100 * reached) / (topic.skills.length * topic.target));
}

/** Learned as far as one day takes it: from here on its reviews, on later days, bring it to the target. */
export const keptByReviews = (skill: Skill): boolean => skill.level >= REVIEWED_FROM;

/**
 * The skill to go on with, once what is due is reviewed: the one asked about last while it is still being learned, else the
 * first that is, else the first short of the target. None once all are there.
 */
export function nextSkill(topic: Topic, log: readonly Answer[]): Skill | undefined {
	const learning = topic.skills.filter((skill) => !keptByReviews(skill));
	const last = log.at(-1)?.skill;
	return (
		learning.find(({ name }) => name === last) ??
		learning[0] ??
		topic.skills.find(({ level }) => level < topic.target)
	);
}

export function dueSkills(topic: Topic, now: number): Skill[] {
	return topic.skills
		.filter((skill) => skill.dueAt !== null && skill.dueAt <= now)
		.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
}

/** How long after it was studied a topic is still the one to go on with. */
const FRESH = 7 * DAY;

/**
 * What of `all` comes up today: the topics with reviews due, the longest due first; where none is, the one studied last,
 * if that was in the last days and there is more to learn in it.
 */
export function today<One extends { readonly topic: Topic; readonly at: number }>(
	all: readonly One[],
	now: number,
): readonly One[] {
	const dueAt = ({ topic }: One) => dueSkills(topic, now)[0]?.dueAt ?? undefined;
	const due = all.filter((one) => dueAt(one) !== undefined);
	if (due.length > 0) return due.sort((a, b) => (dueAt(a) ?? 0) - (dueAt(b) ?? 0));
	const begun = all.filter(({ topic, at }) => {
		const stage = stageOf(topic);
		return stage !== "new" && stage !== "mastered" && now - at < FRESH;
	});
	return begun.sort((a, b) => b.at - a.at).slice(0, 1);
}

/** The topic with the skills `names`, in that order. */
export function planned(topic: Topic, names: readonly string[]): Topic {
	const wanted = names.map((name) => name.trim());
	if (wanted.some((name) => name === "")) throw new RuleError("A skill needs a name.");
	if (new Set(wanted.map(key)).size !== wanted.length) throw new RuleError("Two skills have the same name.");
	const lost = topic.skills.filter(
		(skill) => skill.answers > 0 && !wanted.some((name) => key(name) === key(skill.name)),
	);
	if (lost.length > 0)
		throw new RuleError(`These skills have answers and must stay: ${lost.map((skill) => skill.name).join(", ")}.`);
	return {
		...topic,
		skills: wanted.map((name) => topic.skills.find((skill) => key(skill.name) === key(name)) ?? newSkill(name)),
	};
}

/** The topic with its diagnostic over; `answered` is how many diagnostic answers were recorded. */
export function placed(topic: Topic, answered: number): Topic {
	if (topic.placed) return topic;
	if (topic.skills.length === 0) throw new RuleError("Plan the skills first.");
	if (answered < DIAGNOSTIC_MIN)
		throw new RuleError(`The diagnostic takes at least ${DIAGNOSTIC_MIN} answers; ${answered} recorded.`);
	return { ...topic, placed: true };
}

/** The topic after an answer at `at`, and the answer as the log keeps it. */
export function answered(topic: Topic, given: Recorded, at: number): { topic: Topic; answer: Answer } {
	const index = topic.skills.findIndex((skill) => key(skill.name) === key(given.skill));
	const before = topic.skills[index];
	if (before === undefined)
		throw new RuleError(
			`No skill "${given.skill}". The skills: ${topic.skills.map((skill) => skill.name).join(", ") || "none yet"}.`,
		);
	const stage = stageOf(topic);
	if (stage === "diagnostic" && given.purpose !== "diagnostic")
		throw new RuleError("The diagnostic isn't over: record diagnostic answers, then call place.");
	if (stage !== "diagnostic" && given.purpose === "diagnostic")
		throw new RuleError("The diagnostic is over: record practice, review or assessment answers.");
	if (stage === "learning" && given.purpose === "assessment")
		throw new RuleError(`The final assessment starts once every skill is at level ${topic.target}.`);
	const after = { ...answeredSkill(before, given, at), answers: before.answers + 1 };
	const solved = given.purpose === "assessment" && given.integrative === true && passed(given);
	return {
		topic: {
			...topic,
			skills: topic.skills.map((skill, i) => (i === index ? after : skill)),
			integrated: topic.integrated || solved,
		},
		answer: {
			at,
			skill: before.name,
			purpose: given.purpose,
			tests: given.tests,
			question: given.question,
			answer: given.answer,
			grade: given.grade,
			help: given.help,
			why: given.why,
			from: before.level,
			to: after.level,
		},
	};
}

/** A skill after an answer, by what the answer was for. */
function answeredSkill(skill: Skill, given: Recorded, at: number): Skill {
	switch (given.purpose) {
		case "diagnostic":
			return scheduled({ ...skill, level: Math.max(skill.level, placementOf(given)) }, at);
		case "practice":
			return scheduled(practised(skill, given), at);
		case "review":
			return reviewed(skill, given, at);
		case "assessment":
			if (given.grade === "wrong") return lowered(skill, at);
			return { ...skill, assessed: passed(given) };
	}
}

/** The level one diagnostic answer shows. */
function placementOf({ grade, help, tests }: Recorded): number {
	if (grade === "wrong" || help === "told") return 0;
	const shown = grade === "correct" && help === "none" ? tests : tests - 1;
	return Math.min(shown, PLACED_AT_MOST);
}

/** Correct answers above the level add up to the next one; a failed answer starts the count again. */
function practised(skill: Skill, given: Recorded): Skill {
	if (given.grade === "wrong") return { ...skill, checks: [] };
	// An answer just told proves nothing, and one at or below the level shows nothing new.
	if (given.grade === "partial" || given.help === "told" || given.tests <= skill.level || skill.level >= 5)
		return skill;
	const checks = [
		...skill.checks,
		{ unaided: given.help === "none", edge: given.edge === true, explained: given.explained === true },
	];
	return enough(checks, skill.level + 1)
		? { ...skill, level: skill.level + 1, checks: [] }
		: { ...skill, checks: checks.slice(-10) };
}

/** Whether `checks` earn `level`. */
function enough(checks: Skill["checks"], level: number): boolean {
	const unaided = checks.filter((check) => check.unaided);
	if (level <= 3) return checks.length >= 2 && unaided.length >= 1;
	if (unaided.length < 2) return false;
	return level === 4 || (unaided.some((check) => check.edge) && unaided.some((check) => check.explained));
}

/** A review: passed on time it moves the next one out, failed it lowers the level, anything between comes back tomorrow. */
function reviewed(skill: Skill, given: Recorded, at: number): Skill {
	if (given.grade === "wrong") return lowered(skill, at);
	if (!passed(given)) return { ...skill, reviews: 0, dueAt: skill.level >= REVIEWED_FROM ? at + DAY : null };
	const next = practised(skill, given);
	// Early repetition is practice: it doesn't stretch the interval.
	if (skill.dueAt === null || at < skill.dueAt) return scheduled(next, at);
	const reviews = skill.reviews + 1;
	const days = INTERVALS[Math.min(reviews, INTERVALS.length - 1)] ?? 1;
	return { ...next, reviews, dueAt: at + days * DAY };
}

function lowered(skill: Skill, at: number): Skill {
	const level = Math.max(0, skill.level - 1);
	return { ...skill, level, checks: [], reviews: 0, assessed: false, dueAt: level >= REVIEWED_FROM ? at + DAY : null };
}

/** A skill that reached the reviewed levels gets its first review. */
function scheduled(skill: Skill, at: number): Skill {
	return skill.dueAt === null && skill.level >= REVIEWED_FROM ? { ...skill, dueAt: at + DAY } : skill;
}

const passed = ({ grade, help }: Recorded): boolean => grade === "correct" && help === "none";

const key = (name: string): string => name.trim().toLowerCase();

const newSkill = (name: string): Skill => ({
	name,
	level: 0,
	checks: [],
	reviews: 0,
	dueAt: null,
	assessed: false,
	answers: 0,
});
