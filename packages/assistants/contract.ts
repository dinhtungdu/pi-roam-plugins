// The assistants' names: the way to their sessions, what a session's agent asks about itself, and what is asked before it is done.
import {
	admin,
	arr,
	bool,
	method,
	nullable,
	obj,
	Server,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { assistantsPlugin } from "./plugin.ts";

export const SELECTED_MAX = 4_000;

/** What the person has in front of them: the page's address, its title, the session shown (`""`: none), the words selected. */
export const Looking = obj({
	address: str({ max: 2_000 }),
	title: str({ max: 300 }),
	session: str({ max: 100 }),
	selected: str({ max: SELECTED_MAX }),
});
export type Looking = Static<typeof Looking>;

/** Where one of them lives: his session. */
export const House = obj({ character: str(), session: str() });
export type House = Static<typeof House>;

/** The caller's assistants, those called at least once. */
export const MyAssistants = assistantsPlugin.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { houses: arr(House) },
	methods: {
		/** Answers where he lives, made at the first call. */
		call: method(obj({ character: str() }), obj({ session: str() })),
		/** What the caller has in front of them now; `null`: him. */
		look: method(obj({ character: str(), looking: nullable(Looking) })),
	},
});

/** Whose a session is, for its own worker alone: `character` `""` in all but an assistant's. */
export const Whose = assistantsPlugin.remote("whose", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { now: method(obj({}), obj({ character: str(), looking: nullable(Looking) })) },
});

/** May he? Raised by the call itself, which waits for the answer: an Admin's alone, so never that of someone let into a session. */
export const MayI = assistantsPlugin.request("may-i", {
	version: 1,
	input: obj({ what: str({ max: 20_000 }) }),
	answer: obj({ allow: bool() }),
	answeredBy: { atLeast: admin },
	raisedBy: "agents",
	workerRaise: true,
	notice: false,
	title: messages.message("mayI"),
	describe: ({ what }) => what,
	waiting: "Waiting for the person to allow it",
});
