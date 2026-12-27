// What the page asks the server for: a session's worktree and its pull request, and whether a place could have any.
import {
	arr,
	bool,
	int,
	lit,
	method,
	nullable,
	obj,
	Server,
	SessionId,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { worktreesPlugin } from "./plugin.ts";

/** The worktree a session works in, or why it got none. */
export const Now = obj({
	name: str(),
	branch: str(),
	/** The branch it came from and goes back to. */
	base: str(),
	/** Why the session has no worktree though it was to start in one; `""`: it has one. */
	problem: str(),
});
export type Now = Static<typeof Now>;

/** How the session's folder stands: whether it could have a worktree, and what its own has that the base doesn't. */
export const Look = obj({
	repository: bool(),
	/** The repository has a server its main branch is pushed to. */
	shared: bool(),
	dirty: int(),
	ahead: int(),
	behind: int(),
	/** The place whose sessions go the same way; `null` for a session on its own. */
	place: nullable(WorkspaceId),
	/** Finished work there goes out as a pull request, not straight to the base. */
	pulls: bool(),
});
export type Look = Static<typeof Look>;

const Conflict = obj({ kind: lit("conflict"), files: arr(str()) });

export const UpdateAnswer = union([obj({ kind: lit("updated") }), Conflict]);
export const LandAnswer = union([
	obj({ kind: lit("landed"), commits: int(), pushed: bool(), local: bool() }),
	Conflict,
]);
export type LandAnswer = Static<typeof LandAnswer>;

export const Check = obj({
	name: str(),
	state: union([lit("failed"), lit("running"), lit("passed")]),
	/** Where to read of it; `""`: nowhere. */
	url: str(),
});
export type Check = Static<typeof Check>;

/** What somebody wrote on a pull request; `at`: the file and line it is about, `""` for the whole. */
export const Comment = obj({ id: str(), by: str(), at: str(), says: str() });
export type Comment = Static<typeof Comment>;

/** What keeps GitHub from merging a pull request; `""`: nothing does. */
export const Holds = union([
	lit(""),
	lit("draft"),
	lit("conflict"),
	lit("changes"),
	lit("review"),
	lit("behind"),
	lit("blocked"),
	lit("unknown"),
]);
export type Holds = Static<typeof Holds>;

export const Pull = obj({
	number: int(),
	title: str(),
	url: str(),
	/** Its last commit. */
	head: str(),
	state: union([lit("open"), lit("merged"), lit("closed")]),
	holds: Holds,
	checks: arr(Check),
	comments: arr(Comment),
});
export type Pull = Static<typeof Pull>;

/** What has to be there first for pull requests; `""`: it is. */
export const Lacks = union([lit(""), lit("ghMissing"), lit("ghSignedOut"), lit("notGitHub")]);
export type Lacks = Static<typeof Lacks>;

/**
 * The worktree's pull request, its comments those the agent wasn't sent yet, and how many commits it lacks. `host`:
 * where the repository is when that isn't GitHub, `""` for nowhere.
 */
export const PullLook = obj({ pull: nullable(Pull), unsent: int(), lacks: Lacks, host: str() });
export type PullLook = Static<typeof PullLook>;

export const Published = obj({ number: int(), opened: bool() });
export type Published = Static<typeof Published>;

/** `merged: false`: GitHub does it in its turn. `local`: the main folder has it too. */
export const Merged = obj({ merged: bool(), local: bool() });
export type Merged = Static<typeof Merged>;

/**
 * How a session's work ends, by where finished work goes in its project. `none`: nothing was made in its worktree, or some of it
 * isn't committed. Still to do: `land` on the base, `open` a pull request (or push to `number`). Done, with nothing left:
 * `landed` on the base, `sent` in pull request `number`, `merged` by it.
 */
const EndingAt = union([lit("none"), lit("land"), lit("open"), lit("landed"), lit("sent"), lit("merged")]);
const ENDING = {
	at: EndingAt,
	/** The pull request's; 0 without one. */
	number: int(),
};
export const Ending = obj(ENDING);
export type Ending = Static<typeof Ending>;

/** A session's worktree, for whoever may choose where the session works. */
export const Worktree = worktreesPlugin.remote("worktree", {
	version: 4,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { now: nullable(Now) },
	methods: {
		look: method(obj({}), Look),
		ending: method(obj({}), Ending),
		/** Moves the session into a worktree of its own. */
		begin: method(obj({})),
		/** Puts its commits on top of the newest base. */
		update: method(obj({}), UpdateAnswer),
		/** Puts its commits on the base, shared if the repository is. */
		land: method(obj({}), LandAnswer),
		/** Asks GitHub for its pull request. */
		pull: method(obj({}), PullLook),
		/** Shares its commits, and opens a pull request for them when none is open. */
		publish: method(obj({}), Published),
		/** Merges the pull request, if its last commit is still `head`. */
		merge: method(obj({ number: int(), head: str() }), Merged),
		/** The agent was sent these comments: they are new no more. */
		heard: method(obj({ comments: arr(str()) })),
		/** Moves the session back to the main folder and deletes the worktree with whatever is in it. */
		leave: method(obj({})),
	},
});

/** What came of an agent's move into a worktree. */
export const Moved = obj({
	/** The folder the session works in now, and the project's own. */
	folder: str(),
	root: str(),
	branch: str(),
	base: str(),
	/** It was made for this; else the session worked in it already. */
	fresh: bool(),
	/** The files taken along, and whether they are gone from the project's folder. */
	took: arr(str()),
	away: bool(),
	/** Why none could be taken; `""`: they were, or none were asked for. */
	problem: str(),
	/** What is not committed in the project's folder still. */
	left: arr(str()),
});
export type Moved = Static<typeof Moved>;

export const AgentLandAnswer = union([LandAnswer, obj({ kind: lit("published"), number: int(), opened: bool() })]);
export type AgentLandAnswer = Static<typeof AgentLandAnswer>;

/** The same for the session's own agent, in the middle of its work. */
export const AgentWorktree = worktreesPlugin.remote("agent", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** Moves the session into a worktree of its own, with what isn't committed of the files `take`. */
		begin: method(obj({ take: arr(str()) }), Moved),
		update: method(obj({}), UpdateAnswer),
		/** Its run is over: how its work stands may have changed. */
		ended: method(obj({})),
		/** Puts its commits where finished work goes in this project: on the base, or in a pull request. */
		land: method(obj({}), AgentLandAnswer),
	},
});

/**
 * The sessions whose work is out, as last looked at. `workspace` is Pi itself: they are for whoever may start sessions in
 * all of it, and any other place has none.
 */
export const Shipped = worktreesPlugin.remote("shipped", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { shipped: arr(obj({ session: SessionId, base: str(), ...ENDING })) },
	methods: {},
});

/** A place where sessions are begun, for whoever may start one there. */
export const Start = worktreesPlugin.remote("start", {
	version: 3,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** Whether the place's folder is in a repository; gets the next worktree ready when sessions start in one. */
		look: method(obj({}), obj({ repository: bool() })),
	},
});
