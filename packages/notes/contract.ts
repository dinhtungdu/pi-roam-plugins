// A note put somewhere in Pi: where its file is, and nothing of what is in it. People read it through Pi's own Files, agents with
// their own tools, so who may read the file is decided where it always was.
import {
	arr,
	type EpochMs,
	editor,
	type IdOf,
	int,
	method,
	nullable,
	obj,
	Server,
	type Static,
	str,
	TypedPath,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { messages } from "./messages.ts";
import { notesPlugin } from "./plugin.ts";

/** A note's path in its vault: Markdown, with no way out of the vault. */
export const NotePath = str({ min: 4, max: 1_000, pattern: "^(?!/)(?!(.*/)?\\.\\.?/)[^\\\\\\x00\\r\\n]+\\.md$" });

export const NoteAt = obj({ machine: MachineId, vault: TypedPath, note: NotePath });
export type NoteAt = Static<typeof NoteAt>;

export const NoteView = notesPlugin.view("note");

/** Any Markdown file on This device, shown over whatever page is open: `?modal=tung.notes.note/<its full path>` (`words.ts`). */
export const NoteModalRoute = notesPlugin.modalRoute("note");

export const NoteKind = notesPlugin.thing("note", {
	version: 1,
	make: { atLeast: editor },
	state: { at: nullable(NoteAt) },
	methods: { set: method(NoteAt) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["at"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "set"], atLeast: editor },
	},
	input: NoteAt,
});
export type NoteId = IdOf<typeof NoteKind>;
export const NoteId = str<NoteId>();

export const FoundNote = obj({ vault: str(), note: str(), modified: int<EpochMs>({ min: 0 }) });
export type FoundNote = Static<typeof FoundNote>;

/** The notes of the vaults Obsidian knows on `machine`, the last changed first, for a person who may use that machine. */
export const VaultNotes = notesPlugin.remote("vault-notes", {
	version: 1,
	params: { workspace: WorkspaceId, machine: MachineId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { list: method(obj({}), obj({ vaults: int({ min: 0 }), notes: arr(FoundNote) })) },
});
