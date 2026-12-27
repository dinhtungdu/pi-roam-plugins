// An app's character in a phone's bar: drawn in rows of letters, it looks over the bar's lower edge, dim, and stands up in its
// colours once its app is the one shown. An app without one has its icon there. Other plugins have a copy of this (README, "For
// other plugins"); while this one is off, nobody reads what they give.
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

export type DockCharacter = {
	/**
	 * 16 rows of 16, `.` for nothing: `k` navy, `s` skin, `h` silver, `w` white, `r` red, `e` eyes, `g` gold, `b` blue, `m` mint,
	 * `v` violet, `t` brown, `n` night, and `o` and `i`, the coral and blue of Pi's mark. The first eight are what is seen of it
	 * while it only looks over the edge, so what tells it from the others is there.
	 */
	readonly dots: string;
};

/** What the names of all of them begin with, among the components plugins offer each other. */
export const DOCK_CHARACTERS = "tung.studio.dock-character.";

/** `character` as the web facet of the plugin of `app` contributes it, to Pi's own `Components`, as `homeRows` is. */
export const dockCharacter = (app: string, character: DockCharacter): ReturnType<typeof componentOf> =>
	componentOf(
		{ name: `${DOCK_CHARACTERS}${app}` },
		({ children }: { readonly children: (character: DockCharacter) => ReactNode }) => children(character),
	);
