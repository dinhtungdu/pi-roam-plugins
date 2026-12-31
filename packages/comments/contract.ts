// A thing's comments: threads, each at a place in it, held by everyone who may open the thing; and an agent's way to answer in one.
import {
	arr,
	bool,
	EpochMs,
	method,
	nullable,
	obj,
	oneOf,
	Server,
	SessionId,
	type Static,
	str,
	ThingId,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { commentsPlugin } from "./plugin.ts";

export const QUOTE_MAX = 600;
export const TEXT_MAX = 100_000;

/**
 * A place in a page, found again in its next version: the words marked (`words`) or the text of the part pressed (`part`), what stands
 * around them, the heading above, and for a part its tag and its path in the page.
 */
export const Anchor = obj({
	kind: oneOf("words", "part"),
	quote: str({ max: QUOTE_MAX }),
	before: str({ max: 80 }),
	after: str({ max: 80 }),
	section: str({ max: 200 }),
	tag: str({ max: 60 }),
	path: str({ max: 1_000 }),
});
export type Anchor = Static<typeof Anchor>;

/** An agent asked in a thread: the session it lives in, and its name there. */
export const Asked = obj({ session: SessionId, name: str({ max: 200 }) });
export type Asked = Static<typeof Asked>;

export const Message = obj({ id: str(), author: InputAuthor, parts: arr(SendPart), asked: arr(Asked), at: EpochMs });
export type Message = Static<typeof Message>;

export const Thread = obj({
	id: str(),
	anchor: Anchor,
	done: bool(),
	/** The agents that have not answered yet. */
	waiting: arr(Asked),
	at: EpochMs,
	messages: arr(Message),
});
export type Thread = Static<typeof Thread>;

const Parts = arr(SendPart, { min: 1, max: 200 });

/** The comments on `thing` as seen at `workspace`: for whoever may open it there, each writing as themselves. */
export const ThingComments = commentsPlugin.remote("comments", {
	version: 1,
	params: { workspace: WorkspaceId, thing: ThingId },
	hostAddress: () => Server(),
	admission: obj({ kind: str(), name: str() }),
	state: { threads: arr(Thread) },
	methods: {
		/** A new thread at `anchor`; answers its id. */
		start: method(obj({ anchor: Anchor, parts: Parts }), obj({ thread: str() })),
		say: method(obj({ thread: str(), parts: Parts })),
		done: method(obj({ thread: str(), done: bool() })),
		/** The page itself, to keep as a file; `null` where its kind gives none. */
		file: method(obj({}), nullable(obj({ name: str(), type: str(), text: str() }))),
	},
});

/** What the agent of `session` does in the threads it was asked in. */
export const AgentComments = commentsPlugin.remote("agent", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		reply: method(obj({ thread: str(), text: str({ min: 1, max: TEXT_MAX }) })),
		/** A run that took `threads` in ended: where it has not answered yet, what it said last is the answer. */
		ended: method(obj({ threads: arr(str()), text: str({ max: TEXT_MAX }) })),
	},
});

export type CommentData = {
	readonly thread: string;
	readonly thing: string;
	readonly name: string;
	readonly mention: string;
	readonly quote: string;
	readonly text: string;
};

/** A comment as it stands in the conversation of the agent it asks. */
export const CommentEntry = commentsPlugin.entry<CommentData>("comment");
