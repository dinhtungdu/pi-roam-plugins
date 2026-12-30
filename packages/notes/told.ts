// What agents are told of the notes at their place. The words of a note are never in it: they are read when they are needed.
import type { NoteAt } from "./contract.ts";

export type Named = { readonly name: string; readonly at: Pick<NoteAt, "vault" | "note"> };

const attribute = (value: string) =>
	value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const lineOf = ({ name, at }: Named) =>
	`<note name="${attribute(name)}" path="${attribute(`${at.vault}/${at.note}`)}" vault="${attribute(at.vault)}" />`;

export const KEEPING = `Each is a person's own Markdown file in their notes vault, not a copy. They also change it themselves, on other devices.

- Read it when your work touches it, and again right before you go by it or change it. \`[[Name]]\` in it is the note \`Name.md\` somewhere
  in the same vault: follow one when you need it, and leave the rest of the vault alone, as much in it is private.
- Change it when a person asks, or when keeping the work's notes current is your part (you coordinate the work); in any other session, say
  what should change. Decisions, facts and open questions belong in it. How the work goes, reports and logs don't.
- Before your first change in a vault, read the vault's own rules, \`AGENTS.md\` in its folder, if there is one. They win over this.
- So that a change can be undone: if the vault is a git repository, first commit the note as it is, and that file alone:
  \`git -C VAULT add -- NOTE && git -C VAULT commit -m "Before a change to NOTE" -- NOTE\` ("nothing to commit" is fine). Never push.
- Change it with \`markup edit NOTE --vault VAULT --find OLD --replace NEW\` or \`markup append\` where that command is there (\`markup skill\`
  explains it), else with your edit tool: only the place that changes, in the note's own form. Never replace, rename or delete the file.
- If it isn't at its path, it was renamed or moved. Look for it in the vault, say what you found, and don't make a new one in its place.`;

/** The section for `notes`; none without any. */
export function told(notes: readonly Named[]): string | undefined {
	if (notes.length === 0) return undefined;
	return ["Notes that people put here:", ...notes.map(lineOf), "", KEEPING].join("\n");
}

/**
 * How every agent hands a person a Markdown file, of a vault or not: as a link that shows it over Pi's page (`fileAddress`),
 * never as its bare path, which opens only beside a chat. `base`: where Pi's addresses start for the person.
 */
export const linking = (
	base: string,
) => `When you hand a person a Markdown note on This device (one you wrote, clipped or found, in their Obsidian vault
or not), link it so Pi shows it whole: \`[Its name](${base.replace(/\/+$/, "")}/?modal=tung.notes.note/FULL/PATH.md)\`, the file's full path without
its first \`/\`, each part encoded as in a URL (a space \`%20\`, \`(\` \`%28\`, \`)\` \`%29\`). Give that link instead of the bare path.`;
