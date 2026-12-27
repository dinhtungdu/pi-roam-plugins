// Alfred's names: the thing that makes a session his, the way to that session, and what he asks before he does it.
import {
	bool,
	type IdOf,
	method,
	nullable,
	obj,
	participant,
	Server,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { alfredPlugin } from "./plugin.ts";

/** His name: his session's, and so the one under everything he writes elsewhere. */
export const NAME = "Alfred";

export const SELECTED_MAX = 4_000;

/** What the person has in front of them: the page's address, its title, the session shown (`""`: none), the words selected. */
export const Looking = obj({
	address: str({ max: 2_000 }),
	title: str({ max: 300 }),
	session: str({ max: 100 }),
	selected: str({ max: SELECTED_MAX }),
});
export type Looking = Static<typeof Looking>;

/** Lives in his session alone and makes it his: who he is, what the person looks at, and what he asks first. */
export const AlfredKind = alfredPlugin.thing("alfred", {
	version: 1,
	state: { looking: nullable(Looking) },
	methods: { look: method(obj({ looking: nullable(Looking) })) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["looking"], atLeast: viewer },
		show: { label: messages.message("tickShow"), for: "people", gives: ["read", "look"], atLeast: participant },
	},
	input: obj({}),
});
export type AlfredId = IdOf<typeof AlfredKind>;

/** The caller's Alfred. `session`: his, `""` until he was first called; `thing`: the `AlfredKind` in it. */
export const MyAlfred = alfredPlugin.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { session: str(), thing: str() },
	methods: { call: method(obj({}), obj({ session: str() })) },
});

/** May he? Raised by the call itself, which waits for the answer. */
export const MayI = alfredPlugin.request("may-i", {
	version: 1,
	input: obj({ what: str({ max: 20_000 }) }),
	answer: obj({ allow: bool() }),
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	notice: false,
	title: messages.message("mayI"),
	describe: ({ what }) => what,
	waiting: "Waiting for the person to allow it",
});
