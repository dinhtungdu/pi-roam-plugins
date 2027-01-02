// The assistants' names: the way to their sessions, what a session's agent asks about itself, and what is asked before it is done.
import {
	admin,
	arr,
	bool,
	int,
	method,
	nullable,
	obj,
	Server,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { Ability, May, Say } from "./abilities.ts";
import { Character } from "./character.ts";
import { messages } from "./messages.ts";
import { assistantsPlugin } from "./plugin.ts";
import { Found, Read, ReadFrom, SearchFor } from "./recall.ts";

export const SELECTED_MAX = 4_000;

/** What the person has in front of them: the page's address, its title, the session shown (`""`: none), the words selected. */
export const Looking = obj({
	address: str({ max: 2_000 }),
	title: str({ max: 300 }),
	session: str({ max: 100 }),
	selected: str({ max: SELECTED_MAX }),
});
export type Looking = Static<typeof Looking>;

/** Where one of them lives: his session, what he may do, and the sessions he looks after. */
export const House = obj({ character: str(), session: str(), may: May, cares: arr(SessionId) });
export type House = Static<typeof House>;

/** The caller's assistants, those called at least once. */
export const MyAssistants = assistantsPlugin.remote("mine", {
	version: 3,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	/** `cast`: every assistant there is, the one Cmd+I calls first. */
	state: { houses: arr(House), cast: arr(Character) },
	methods: {
		/** Answers where he lives, made at the first call. */
		call: method(obj({ character: str() }), obj({ session: str() })),
		/** What the caller has in front of them now; `null`: him. */
		look: method(obj({ character: str(), looking: nullable(Looking) })),
		/** The person's say in one kind of what he does. */
		allow: method(obj({ character: str(), ability: Ability, say: Say })),
	},
});

/** A session he looks after: its name, what he gave it first, and how often he sent it back since the person last spoke to him. */
export const Care = obj({ session: SessionId, name: str(), task: str(), rounds: int() });
export type Care = Static<typeof Care>;

/** How a run of a session ended, and what it asked by a card meanwhile. */
export const Ended = obj({ failed: nullable(str()), asks: arr(str()) });
export type Ended = Static<typeof Ended>;

/** As often he sends a session back by himself; then it is the person's to say. */
export const ROUNDS_MAX = 3;
export const TASK_MAX = 50_000;

/** What a session's own worker asks and tells of the assistants: whose it is (`character` `""` in all but theirs), and how it went. */
/** How he looks after a session, to put back when a send failed. */
export const Cared = obj({ task: str(), rounds: int(), seen: int(), asking: bool() });
export type Cared = Static<typeof Cared>;

export const Whose = assistantsPlugin.remote("whose", {
	version: 4,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** `memory`: the page he keeps, a thing's id. */
		now: method(
			obj({}),
			obj({
				character: str(),
				him: nullable(Character),
				looking: nullable(Looking),
				may: May,
				memory: str(),
				cares: arr(Care),
			}),
		),
		/**
		 * He will give `session` work, and looks after it from then on; `told`: the person spoke to him last. Answers its name,
		 * the count, the words to send it through Pi's agent to agent, and how he looked after it before (`null`: not).
		 */
		handOver: method(
			obj({ session: SessionId, message: str({ min: 1, max: TASK_MAX }), told: bool() }),
			obj({ name: str(), rounds: int(), text: str(), before: nullable(Cared) }),
		),
		/** The send of a handOver failed: he looks after `session` as `before` again, so that it doesn't count. */
		unsent: method(obj({ session: SessionId, before: nullable(Cared) }), bool()),
		letGo: method(obj({ session: SessionId }), bool()),
		/** What was said in the person's other sessions, and around one of its messages: as the person, in his session alone. */
		search: method(SearchFor, Found),
		read: method(ReadFrom, Read),
		/** A run of the calling session's main conversation ended. */
		ended: method(Ended),
	},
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
