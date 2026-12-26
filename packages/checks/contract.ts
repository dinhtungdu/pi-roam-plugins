// A session's proof as its page and its own agent reach it: what should be true and how each of it was tried, the project's
// commands, what they said last and of which files, and the goal the agent works towards.
import {
	arr,
	bool,
	int,
	lit,
	MessageSchema,
	method,
	nullable,
	obj,
	oneOf,
	PersonId,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { Run as DriveRun } from "./drive.ts";
import { checksPlugin } from "./plugin.ts";

export const COMMANDS_MAX = 12;
export const ROUNDS = 5;
export const ROUNDS_MAX = 20;

export const Commands = arr(str({ min: 1, max: 500 }), { max: COMMANDS_MAX });

/** One command as it went, or goes: its exit code (`null`: it didn't end by itself) and the end of its output. */
export const Result = obj({
	command: str(),
	state: oneOf("waiting", "running", "passed", "failed"),
	exit: nullable(int()),
	output: str(),
	/** How long it took (ms). */
	took: int(),
});
export type Result = Static<typeof Result>;

/**
 * How the files there are now stand: `none`: no commands are set; `unknown`: they never ran here; `stale`: the files or
 * the commands changed since they ran.
 */
export const Standing = oneOf("none", "unknown", "passed", "failed", "stale", "running");
export type Standing = Static<typeof Standing>;

/**
 * What the agent works towards. `over`: `""` while it goes on; `reached`: the checks pass; `rounds`: too many;
 * `same`: one failure kept coming back; `stopped`: by a person; `failed`: the agent or the checks couldn't go on (`why`).
 */
export const Goal = obj({
	text: str({ max: 8_000 }),
	/** How often the agent may try, and which try this is, from 1. */
	rounds: int({ min: 1, max: ROUNDS_MAX }),
	round: int({ min: 1 }),
	over: oneOf("", "reached", "rounds", "same", "stopped", "failed"),
	why: nullable(MessageSchema),
	/** What failed at the end of each round, as `failureOf` names it. */
	failures: arr(str()),
	by: nullable(obj({ person: PersonId, name: str() })),
});
export type Goal = Static<typeof Goal>;

/** What should be true when the work is done, a point each, in a person's words and for one to check. */
export const POINTS_MAX = 12;
export const STEPS_MAX = 20;
export const Points = arr(str({ min: 1, max: 300 }), { max: POINTS_MAX });

/** What was seen at a step, and whether it was as it should be. */
const SEEN = {
	saw: str(),
	held: bool(),
	/** What there is to look at: a picture, a film whose still that is (`""`: none), and what a program printed or was read
	 * underneath, as it was. */
	picture: nullable(obj({ path: str(), width: int(), height: int() })),
	film: str(),
	read: str(),
};
export const Seen = obj(SEEN);
export type Seen = Static<typeof Seen>;
/** One step of the way a person takes. `before`: the same step on the files from before the fix. */
export const Step = obj({ did: str(), ...SEEN, before: nullable(Seen) });
export type Step = Static<typeof Step>;

/** One try of a point, by a session that didn't do the work. */
export const Try = obj({
	/** Exactly the files it was on, as git would name them. */
	tree: str(),
	at: int(),
	by: SessionId,
	/** The agent of its own in that session that tried it, by its conversation (`""`: the session's own). */
	conversation: str(),
	/** The session's name then. */
	name: str(),
	/** Where its pictures are. */
	machine: str(),
	steps: arr(Step),
	/** What kept it from being tried to the end (`""`: nothing). */
	why: str(),
});
export type Try = Static<typeof Try>;

/** `stale`: tried, on files that are no more. `unchecked`: it couldn't be tried, which never counts as proven. */
export const PointStanding = oneOf("untried", "proven", "failed", "unchecked", "stale");
export type PointStanding = Static<typeof PointStanding>;

/** A point as the page shows it, with the try that counts for the files there are, or else the last. */
export const Point = obj({ id: int(), text: str(), standing: PointStanding, last: nullable(Try) });
export type Point = Static<typeof Point>;

/** A point as an agent or another plugin reads it. `note`: what went wrong, or why it wasn't checked. */
export const PointBrief = obj({ id: int(), text: str(), standing: PointStanding, note: str() });
export type PointBrief = Static<typeof PointBrief>;

/** How many points stand how. */
export const Tally = obj({
	all: int(),
	proven: int(),
	failed: int(),
	unchecked: int(),
	stale: int(),
	untried: int(),
});
export type Tally = Static<typeof Tally>;

export const Now = obj({
	/** Whether anyone knows yet: not in the first moment, while the session's folder is looked at. */
	looked: bool(),
	/** The commands alone. */
	standing: Standing,
	tally: Tally,
	/** Points and commands together: `passed` only when all of it is so. */
	whole: Standing,
	/** The commands in force, and those an agent proposed instead. */
	commands: arr(str()),
	proposed: nullable(arr(str())),
	results: arr(Result),
	/** When they last ran to the end (epoch ms), `0`: never. */
	at: int(),
	/** The files changed while they ran, so what they said is of no one state. */
	moved: bool(),
	goal: nullable(Goal),
	/** Why there can't be checks here: no repository, a machine out of reach, git's own words. */
	problem: nullable(MessageSchema),
	/** There is what an app is used with, so points can be tried. */
	able: bool(),
	/** An agent of its own tries the points now, or will once another session's are through. */
	trying: nullable(obj({ waits: bool(), at: int(), conversation: str() })),
	/** Why the last time came to nothing. */
	trouble: nullable(MessageSchema),
});
export type Now = Static<typeof Now>;

export const GoalText = str({ min: 1, max: 8_000 });
export const Rounds = int({ min: 1, max: ROUNDS_MAX });

/** A session's checks, for whoever may choose where the session works: they run commands there. */
export const SessionChecks = checksPlugin.remote("session", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	/** `points`: with their steps, for whoever looks at them. */
	state: { now: Now, points: arr(Point) },
	methods: {
		/** The commands the project's own files suggest. */
		suggested: method(obj({}), arr(str())),
		/** Puts `commands` in force for every session in this folder; it also settles what was proposed. */
		use: method(obj({ commands: Commands })),
		dismiss: method(obj({})),
		run: method(obj({})),
		/** Stops the run under way, and the goal. */
		stop: method(obj({})),
		aim: method(obj({ text: GoalText, rounds: Rounds })),
		/** Has the points proven now, also with the project's switch off; without any it finds out what they are. */
		prove: method(obj({})),
		/** Stops that. */
		leave: method(obj({})),
	},
});

/** How a run ended, as an agent or another plugin reads it. */
export const Outcome = obj({
	/** `stopped`: before the end. `stale`: the files changed while the commands ran. */
	state: oneOf("none", "passed", "failed", "stale", "stopped"),
	results: arr(Result),
});
export type Outcome = Static<typeof Outcome>;

/** What was seen, as an agent gives it: its files are kept already. */
export const Given = obj({
	point: int(),
	why: str({ max: 1_000 }),
	steps: arr(Step, { max: STEPS_MAX }),
	before: str({ max: 200 }),
	/** The run of the app its steps are from, as it was written down while the app was used (`""`: the agent's own files). */
	run: str({ max: 200 }),
	/** One of the steps was to make it fail, not only to see it work. */
	hard: bool(),
});
export type Given = Static<typeof Given>;

/** How a run of a conversation ended: `failed`: why, when it did not answer; `stopped`: someone stopped it. */
const Ended = { failed: nullable(str({ max: 2_000 })), stopped: bool() };
/** Which of the session's conversations asks. */
const Asker = { conversation: str() };

/** What the session's agents ask, and what its worker tells. */
export const AgentChecks = checksPlugin.remote("agent", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		propose: method(obj({ commands: Commands }), union([obj({ kind: lit("proposed") }), obj({ kind: lit("same") })])),
		run: method(obj({}), Outcome),
		/** Says the session's points, all of them; `refused`: why not (`""`: they are said). */
		say: method(obj({ ...Asker, points: Points }), obj({ refused: str(), points: arr(PointBrief) })),
		/** The points it is to prove (`proves`), read as it begins; else its own. */
		points: method(obj(Asker), obj({ proves: bool(), refused: str(), points: arr(PointBrief) })),
		/** Whose uploads keep what it shows: the session it proves for. */
		shelf: method(obj(Asker), obj({ refused: str(), place: str() })),
		/** What was written down of the runs its steps are from: `run` on the files as they are, `before` on an earlier commit (`""`: none). */
		driven: method(
			obj({ ...Asker, run: str(), before: str() }),
			obj({ refused: str(), run: nullable(DriveRun), before: nullable(DriveRun) }),
		),
		/** Puts down how a point went. `before`: the commit its steps' `before` was seen on (`""`: none). */
		prove: method(obj({ ...Asker, given: Given }), obj({ refused: str(), standing: PointStanding })),
		/** The main conversation begins to work: how the files stand now is what its work is held against. */
		began: method(obj({})),
		/** A turn of the main conversation ended. */
		ended: method(obj(Ended)),
		/** A turn of the agent that proves its points ended. */
		tried: method(obj({ ...Asker, ...Ended })),
	},
});

/** What Pi says to the agent for a goal, as the transcript shows it: without what only the agent needs. */
export type Said = {
	readonly kind: "aim" | "again";
	readonly text: string;
	readonly round: number;
	readonly of: number;
};
export const SaidEntry = checksPlugin.entry<Said>("said");

/** How the points stood once they were tried, as a line in the conversation. `rounds`: how often they failed in a row. */
export type Tried = Pick<Tally, "all" | "proven" | "failed" | "unchecked"> & {
	/** What became of it: all is as it should be, or was sent back to be mended, or is left to the person. */
	readonly then: "done" | "again" | "over";
	/** What the one who tried it saw besides, in its words. */
	readonly besides?: string;
};
export const TriedEntry = checksPlugin.entry<Tried>("tried");
