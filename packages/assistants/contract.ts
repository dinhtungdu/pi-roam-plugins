// The assistants' names: the thing that makes a session one's own, the way to those sessions, and what is asked before it is done.
import {
	arr,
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

/** Lives in his session alone and makes it his: who he is, what the person looks at, and what he asks first. */
export const AssistantKind = assistantsPlugin.thing("assistant", {
	version: 1,
	/** `character`: whose it is (`cast.ts`). */
	state: { character: str(), looking: nullable(Looking) },
	methods: { look: method(obj({ looking: nullable(Looking) })) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["character", "looking"], atLeast: viewer },
		show: { label: messages.message("tickShow"), for: "people", gives: ["read", "look"], atLeast: participant },
	},
	input: obj({ character: str() }),
});
export type AssistantId = IdOf<typeof AssistantKind>;

/** Where one of them lives: his session, and the `AssistantKind` in it. */
export const House = obj({ character: str(), session: str(), thing: str() });
export type House = Static<typeof House>;

/** The caller's assistants, those called at least once. */
export const MyAssistants = assistantsPlugin.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { houses: arr(House) },
	methods: { call: method(obj({ character: str() }), obj({ session: str() })) },
});

/** May he? Raised by the call itself, which waits for the answer. */
export const MayI = assistantsPlugin.request("may-i", {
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
