// What the page and a session's worker ask the server for, and the machine an orb is in Pi.
import {
	bool,
	type IdOf,
	lit,
	method,
	nullable,
	obj,
	oneOf,
	Server,
	SessionId,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { orbsPlugin } from "./plugin.ts";

/** How a ready Orb's `problem` begins when its project is there and only its setup script failed. */
export const SETUP = "setup: ";

/** What the machine that stands for a fresh orb is called. */
export const MACHINE = "Amp Orb";

/**
 * An Amp Orb, a machine as an SSH host is. The one in Pi (the seed) stands for a fresh one: a new session that is to work
 * there gets an orb of its own, which is another of this kind, in that session. Only this plugin makes them.
 */
export const OrbKind = orbsPlugin.thing("orb", {
	implements: Machine,
	version: 1,
	seed: { name: MACHINE, input: {} },
	ticks: {},
	input: obj({}),
});
export type OrbId = IdOf<typeof OrbKind>;
export const OrbId = str<OrbId>({ min: 1, max: 200 });

/** `left`: it failed, and the session works where it would have without one. `problem`: why, or what a ready one lacks. */
export const Now = obj({
	step: union([lit("starting"), lit("ready"), lit("failed"), lit("left")]),
	problem: str(),
	/** The orb's page at Amp; `""`: none yet. */
	page: str(),
});
export type Now = Static<typeof Now>;

/**
 * Amp's sizes with their list price an hour, the smallest first. The largest is left out: Amp has it for few plans only.
 */
export const SIZES = [
	{ size: "a1.tiny", cpus: 1, memory: 2, price: "$0.08" },
	{ size: "a1.small", cpus: 2, memory: 4, price: "$0.17" },
	{ size: "a1.medium", cpus: 4, memory: 8, price: "$0.33" },
	{ size: "a1.large", cpus: 8, memory: 16, price: "$0.66" },
	{ size: "a1.xxlarge", cpus: 16, memory: 32, price: "$1.32" },
] as const;
export const Size = oneOf("a1.tiny", "a1.small", "a1.medium", "a1.large", "a1.xxlarge");
export type Size = Static<typeof Size>;
export const FIRST_SIZE: Size = "a1.small";

/** How large new orbs are, for Pi's owner, who pays for them. `size` is `null` on a session's own orb: it is as it is. */
export const OrbSize = orbsPlugin.remote("size", {
	version: 1,
	params: { machine: OrbId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { size: nullable(Size) },
	methods: { choose: method(obj({ size: Size })) },
});

/** How large the orb of the next session begun in `workspace` is, for Pi's owner: chosen for that one, else as for all. */
export const NextSize = orbsPlugin.remote("next-size", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { size: Size },
	methods: { choose: method(obj({ size: Size })) },
});

/**
 * Where a new session of the place works by default off an orb: its project's folder (`at`), or none outside a project;
 * `orb`: whether its default is an orb.
 */
export const StartFolder = orbsPlugin.remote("start-folder", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		find: method(
			obj({}),
			obj({ project: bool(), orb: bool(), at: nullable(obj({ machine: str(), folder: str() })) }),
		),
	},
});

/** A session's orb, for whoever is in the session. */
export const SessionOrb = orbsPlugin.remote("session", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { now: nullable(Now) },
	methods: {
		/** Works where the session would have without an orb. */
		leave: method(obj({})),
	},
});

/** How a session's worker reaches the orb its agent works in. */
export const Targets = orbsPlugin.remote("targets", {
	version: 1,
	params: { workspace: WorkspaceId, machine: OrbId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/** The portal's cookie; `fresh`: the last one was refused. */
		cookie: method(obj({ fresh: bool() }), obj({ cookie: str() })),
		/** While it starts: where its project is there, and on this Mac (`""`: nowhere it can be read); `null` once started. */
		starting: method(obj({}), nullable(obj({ folder: str(), home: str(), from: str() }))),
		/** Waits until the orb is up, and answers its portal and pi-env's name there. */
		ready: method(obj({}), obj({ url: str(), sha: str() })),
	},
});
