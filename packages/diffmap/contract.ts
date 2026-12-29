// What a map is, and who reaches it: the page reads a session's map and its notes and asks about a part; the session's own
// agent draws the map and answers the notes.
import {
	arr,
	bool,
	described,
	int,
	method,
	nullable,
	obj,
	opt,
	Server,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { diffmapPlugin } from "./plugin.ts";

const Id = str({ min: 1, max: 80 });

/** A band of the architecture, drawn top to bottom in the order given: entry points over what they use. */
export const Layer = obj({
	id: described(Id, "A short id of your own, used by boxes"),
	name: described(str({ min: 1, max: 60 }), "Two or three words: Entry points, Controllers, Storage"),
	note: opt(described(str({ max: 200 }), "What its parts have in common, in one line")),
});

/** A part of the change: what a reader thinks of as one thing, with the files that make it. */
export const Box = obj({
	id: described(Id, "A short id of your own, used by edges and flows"),
	layer: described(Id, "The id of its layer"),
	name: described(str({ min: 1, max: 60 }), "Its name as a reader would say it: Search controller"),
	note: described(
		str({ max: 600 }),
		"What changed in it and why, in plain words, two or three sentences; a question for the reviewer may end it",
	),
	files: described(
		arr(str({ min: 1, max: 500 }), { max: 300 }),
		"Its changed files, as paths from the repository's root; every changed file belongs to one box",
	),
});

/** One part calling, using or feeding another. */
export const Edge = obj({
	from: Id,
	to: Id,
	label: opt(described(str({ max: 80 }), "What goes along it, in a few words")),
});

/** A path through the parts, as a request or an event takes it. */
export const Flow = obj({
	name: described(str({ min: 1, max: 80 }), "What happens, as a reader would say it: A query reaches a mongot"),
	steps: arr(
		obj({
			box: described(Id, "The box this step happens in"),
			text: described(str({ min: 1, max: 300 }), "What happens there, in one sentence"),
		}),
		{ min: 1, max: 20 },
	),
});

/** The architecture of a change as the agent sees it. */
export const ChangeMap = obj({
	title: described(str({ min: 1, max: 120 }), "What the change does, in a few words"),
	summary: described(str({ max: 1200 }), "What it does and why, for someone who hasn't seen it, a short paragraph"),
	layers: arr(Layer, { min: 1, max: 8 }),
	boxes: arr(Box, { min: 1, max: 40 }),
	edges: arr(Edge, { max: 120 }),
	flows: arr(Flow, { max: 10 }),
});
export type ChangeMap = Static<typeof ChangeMap>;

/** A changed file and its patch, as git wrote it, the lines of its hunks only. */
export const FilePatch = obj({
	path: str(),
	added: int(),
	removed: int(),
	/** The unified diff's hunks; `""` for a binary file or one too large to keep. */
	patch: str(),
});
export type FilePatch = Static<typeof FilePatch>;

/** The map and the change it was drawn from, when. */
export const Drawn = obj({
	map: ChangeMap,
	files: arr(FilePatch),
	/** What the change is compared with: a branch's name or a commit. */
	base: str(),
	at: int(),
});
export type Drawn = Static<typeof Drawn>;

/** What a note is about: the whole map (all `""`), a box, an edge (`box` and `to`), or a line of a file (`path`, `line`). */
export const Target = obj({
	box: str({ max: 80 }),
	to: str({ max: 80 }),
	path: str({ max: 500 }),
	/** In the new file, 1-based; 0 for none. */
	line: int({ min: 0 }),
	/** The line's text as the person saw it. */
	quote: str({ max: 2000 }),
});
export type Target = Static<typeof Target>;

/** A question or remark of a person's, and the agent's answer (`""` until it comes). */
export const Note = obj({
	id: str(),
	on: Target,
	text: str(),
	by: str(),
	at: int(),
	answer: str(),
});
export type Note = Static<typeof Note>;

/** A session's map, for the people who may write to its agent. */
export const MapView = diffmapPlugin.remote("view", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { drawn: nullable(Drawn), notes: arr(Note) },
	methods: {
		/** Keeps the note and sends it to the session's agent as the caller's message. */
		ask: method(obj({ on: Target, text: str({ min: 1, max: 4000 }) })),
		forget: method(obj({ note: str() })),
		/** Sends words to the session's agent as the caller's message: "Draw a diff map of this change." */
		say: method(obj({ text: str({ min: 1, max: 400 }) })),
	},
});

/** The same for the session's own agent: it draws the map and answers notes. */
export const AgentMap = diffmapPlugin.remote("map", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		draw: method(Drawn),
		answer: method(obj({ note: str(), text: str({ min: 1, max: 8000 }) }), obj({ found: bool() })),
	},
});

/** A note sent to the agent, as the person's message in the transcript. */
export const NoteEntry = diffmapPlugin.entry<{ readonly note: string; readonly about: string; readonly text: string }>(
	"note",
);
