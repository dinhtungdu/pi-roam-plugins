// A note's words and names: how one is found, what of it is shown, and its address in Markup.
import type { FoundNote } from "./contract.ts";

/** `text` as it is looked for: without accents, as they are seldom typed on the way to a note ("mo quan" is "Mở quán"). */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();

/** What a note is called: its file's name without the ending. */
export const nameOf = (note: string) =>
	note
		.slice(note.lastIndexOf("/") + 1)
		.replace(/\.md$/, "")
		.normalize("NFC");

/** The folder it is in, in its vault; `""` at its top. */
export const folderOf = (note: string) => note.slice(0, Math.max(0, note.lastIndexOf("/")));

/** The notes that have every word of `query`, those that have them in their name first; else in the order given. */
export function matching(notes: readonly FoundNote[], query: string, most: number): readonly FoundNote[] {
	const words = plain(query).split(/\s+/).filter(Boolean);
	if (words.length === 0) return notes.slice(0, most);
	const whole = words.join(" ");
	const ranked = notes.flatMap((each) => {
		const name = plain(nameOf(each.note));
		const path = plain(each.note);
		if (!words.every((word) => path.includes(word))) return [];
		const rank = name === whole ? 0 : name.startsWith(whole) ? 1 : words.every((word) => name.includes(word)) ? 2 : 3;
		return [{ each, rank }];
	});
	return ranked
		.sort((a, b) => a.rank - b.rank)
		.slice(0, most)
		.map(({ each }) => each);
}

/** Opens `note` (its path in Markup's notes folder, which is the vault) in Markup, the notes app on this Mac. */
export const inMarkup = (note: string) => `markup://open?path=${encodeURIComponent(note)}`;

/** What stands in a local link's address for one of Obsidian's. */
const LINK = "note:";
const asAddress = (note: string) =>
	`./${LINK}${encodeURIComponent(note).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"))}`;

/** `text` as Markdown for Pi: without its front matter, and with Obsidian's `[[links]]` as links. Code stays as it is. */
export function shown(text: string): string {
	const body = text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");
	return body.replace(
		/(^(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\2[^\n]*$|$(?![\s\S])))|(`+)[^`\n]+\3|!?\[\[([^[\]|\n]*)(?:\\?\|([^[\]\n]*))?\]\]/gm,
		(whole, _fence, _marks, _ticks, target?: string, label?: string) => {
			if (target === undefined) return whole;
			const [note = ""] = target.split("#");
			const words = (label || target.replace(/^#/, "")).replace(/([\\[\]*_`])/g, "\\$1");
			return note.trim() === "" ? words : `[${words}](${asAddress(note.trim())})`;
		},
	);
}

/** The note a local link's address `raw` leads to, one that `shown` made or one written as Markdown; none for any other. */
export function linkedNote(raw: string): string | undefined {
	try {
		if (raw.startsWith(`./${LINK}`)) return decodeURIComponent(raw.slice(LINK.length + 2));
		const path = decodeURIComponent(raw.split("#")[0] ?? "");
		return path.endsWith(".md") && !path.startsWith("/") ? path : undefined;
	} catch {
		return undefined;
	}
}

/** The file a modal route's piece names: a full path to a Markdown file, with no way up; none for any other. */
export function fileOfPiece(piece: readonly string[]): string | undefined {
	if (piece.length === 0 || piece.some((part) => part === "." || part === ".." || part.includes("\\")))
		return undefined;
	const path = `/${piece.join("/")}`;
	return path.endsWith(".md") ? path : undefined;
}

/** The piece of the modal route's address for the file at `path`. */
export const pieceOfFile = (path: string): string[] => path.split("/").filter(Boolean);

/** The address that shows the file at `path` over the page, on the Pi at `base`: every part of the path encoded. */
export const fileAddress = (base: string, path: string) =>
	`${base.replace(/\/+$/, "")}/?modal=tung.notes.note/${pieceOfFile(path)
		.map((part) => encodeURIComponent(part).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29")))
		.join("/")}`;

/**
 * The note `[[target]]` leads to among `notes` (paths in one vault), as Obsidian finds it: that path, else a note of that
 * name, the one nearest the top first; none when no note has it.
 */
export function resolved(notes: readonly string[], target: string): string | undefined {
	const want = target.endsWith(".md") ? target : `${target}.md`;
	if (notes.includes(want)) return want;
	return notes.filter((note) => note.endsWith(`/${want}`)).sort((a, b) => a.length - b.length)[0];
}
