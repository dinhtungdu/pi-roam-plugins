// What the page and a session's worker ask the server for, and the machine an orb is in Pi.
import {
	bool,
	type IdOf,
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
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { orbsPlugin } from "./plugin.ts";

/**
 * An Amp orb, a machine as an SSH host is. The one in Pi (the seed) stands for a fresh one: a new session that is to work
 * there gets an orb of its own, which is another of this kind, in that session. Only this plugin makes them.
 */
export const OrbKind = orbsPlugin.thing("orb", {
	implements: Machine,
	version: 1,
	seed: { name: "Amp orb", input: {} },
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

/** A place where sessions are begun: whether the next one there starts in an orb. For one session: each costs money. */
export const Start = orbsPlugin.remote("start", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { offered: bool(), on: bool() },
	methods: { turn: method(obj({ on: bool() })) },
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
		starting: method(obj({}), nullable(obj({ folder: str(), from: str() }))),
		/** Waits until the orb is up, and answers its portal and pi-env's name there. */
		ready: method(obj({}), obj({ url: str(), sha: str() })),
	},
});
