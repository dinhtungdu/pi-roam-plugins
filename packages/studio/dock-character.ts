// An app's character in a phone's bar: drawn in rows of letters, it hangs half hidden from the page above and comes down whole
// once its app is the one shown. An app without one has its icon there. Other plugins have a copy of this (README, "For
// other plugins"); while this one is off, nobody reads what they give.
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

/**
 * 16 rows of 16, `.` for nothing. `k` navy, `s` skin, `h` silver, `w` white, `r` red, `e` eyes, `g` gold, `b` blue, `m` mint,
 * `v` violet, `n` night, and `o` and `i`, the coral and blue of Pi's mark.
 */
type Drawing = {
	readonly dots: string;
	/** Each dot of its eyes, column and row: they blink, and look at the app shown. */
	readonly eyes: readonly (readonly [number, number])[];
};

export type DockCharacter = Drawing & {
	/** Its last nine rows are what is seen of it while it hangs, so its face is there. */
	readonly eyesIn?: "e" | "w";
	/** The row its cord ends at; without one it has none. */
	readonly cord?: number;
	/** How it is once it is down, where that is another drawing. */
	readonly down?: Drawing;
	readonly comes: "swinging" | "lowered" | "darting" | "fluttering" | "floating";
};

/** What the names of all of them begin with, among the components plugins offer each other. */
export const DOCK_CHARACTERS = "tung.studio.dock-character.";

/** `character` as the web facet of the plugin of `app` contributes it, to Pi's own `Components`, as `homeRows` is. */
export const dockCharacter = (app: string, character: DockCharacter): ReturnType<typeof componentOf> =>
	componentOf(
		{ name: `${DOCK_CHARACTERS}${app}` },
		({ children }: { readonly children: (character: DockCharacter) => ReactNode }) => children(character),
	);
