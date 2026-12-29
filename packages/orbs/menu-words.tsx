// Pi's location menu calls an orb picked as a place's default "Scratch folder at Amp Orb", under "<place>'s folder", as if
// it were a folder on a machine. An orb is new for each session and has no folder to speak of, so the row reads "Amp Orb"
// and its group "<place>'s default". Under "Folder on Amp Orb", Home and Browse… are hidden: only its scratch folder means
// anything there; with the orb the place's default above, the whole group goes, as the same choice twice.
//
// The words are Pi's, so they are marked and their style (`button.module.css`) shows ours in their place, by the names Pi
// puts on the rows. Pi reuses a row or a group for another machine's, so every change takes all marks away and puts them
// back where they still belong.

import { messages as sessions } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { MACHINE } from "./contract.ts";
import { messages } from "./messages.ts";

const MENU = "[data-command-menu]";
const MARKS = ["tungJustOrb", "tungOrbHint", "tungOrbHeading", "tungOrbAway"] as const;
const MARKED = "[data-tung-just-orb], [data-tung-orb-heading], [data-tung-orb-away]";

export function MenuWords() {
	const said = useMessages(sessions).t;
	const { t } = useMessages(messages);
	const row = said("folderAtMachine", said("scratchFolder"), MACHINE);
	const hint = t("newEach");
	const onOrb = said("folderOnMachine", MACHINE);
	const home = said("home");
	const browse = said("browse");
	useEffect(() => {
		const rowOf = (within: ParentNode, name: string) =>
			within.querySelector<HTMLElement>(`[data-command-row=${CSS.escape(name)}]`);
		const mark = (menu: Element) => {
			for (const each of menu.querySelectorAll<HTMLElement>(MARKED))
				for (const one of MARKS) delete each.dataset[one];
			const theDefault = rowOf(menu, row);
			const label = theDefault?.querySelector<HTMLElement>("[data-command-label]");
			if (label !== null && label !== undefined) {
				// Pi's words are as small as can be, so what stands for them keeps their size.
				label.style.setProperty("--tung-orb-size", getComputedStyle(label).fontSize);
				label.dataset.tungJustOrb = MACHINE;
				label.dataset.tungOrbHint = hint;
				const heading = theDefault?.closest("[data-command-group]")?.firstElementChild;
				if (heading instanceof HTMLElement && heading.textContent !== null) {
					heading.style.setProperty("--tung-orb-size", getComputedStyle(heading).fontSize);
					heading.dataset.tungOrbHeading = t("placeDefault", heading.textContent);
				}
			}
			for (const group of menu.querySelectorAll<HTMLElement>("[data-command-group]")) {
				if (group.firstElementChild?.textContent !== onOrb) continue;
				if (theDefault !== null) group.dataset.tungOrbAway = "";
				else
					for (const name of [home, browse]) {
						const found = rowOf(group, name);
						if (found !== null) found.dataset.tungOrbAway = "";
					}
			}
		};
		// Only children are watched, not attributes: the marks themselves change nothing it sees.
		const seen = new MutationObserver(() => {
			const menu = document.querySelector(MENU);
			if (menu !== null) mark(menu);
		});
		seen.observe(document.body, { childList: true, subtree: true, characterData: true });
		return () => seen.disconnect();
	}, [row, hint, t, onOrb, home, browse]);
	return null;
}
