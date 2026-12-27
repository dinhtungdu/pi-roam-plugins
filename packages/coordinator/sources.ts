// A file or folder put in Context. It is Pi's own Instructions in the coordinator's place, so it reaches the coordinator and
// every thread, and is changed and removed as any. Its text names the path alone, never what is in it: agents read that when
// they need it, so what changes there or arrives there needs no word from anybody. How they treat it is in `prompts.ts`.

/** What was put in Context. */
export type Source = { readonly kind: "file" | "folder"; readonly path: string };

/** The longest name a thing may start with here. */
const NAME_MAX = 200;

const LEADS = { file: "Context file: ", folder: "Context folder: " } as const;

/** What agents are told of it at first; people may change the words after its first line. */
const USES = {
	file: "The coordinator keeps it up to date.",
	folder:
		"Files are added to it over time. The coordinator keeps the notes in it up to date and leaves reports as they came.",
} as const;

/** The instructions for `source`. */
export function sourceText({ kind, path }: Source): string {
	return `${LEADS[kind]}${path}\n${USES[kind]}`;
}

/** The file or folder the instructions `text` begin with; none in any others. */
export function sourceIn(text: string): Source | undefined {
	const [first = ""] = text.split("\n", 1);
	for (const kind of ["file", "folder"] as const) {
		const path = first.startsWith(LEADS[kind]) ? first.slice(LEADS[kind].length).trim() : "";
		if (path !== "") return { kind, path };
	}
	return undefined;
}

/** What `path` is called: its last part, in either system's spelling. */
export function sourceName(path: string): string {
	return (path.split(/[/\\]/).findLast((part) => part !== "") ?? path).slice(0, NAME_MAX);
}
