// Pi's location menu calls an orb picked as a place's default "Scratch folder at Amp Orb", under "<place>'s folder", as if
// it were a folder on a machine. An orb is new for each session and has no folder to speak of, so the row reads "Amp Orb"
// and its group "<place>'s default". Under "Folder on Amp Orb", Home and Browse… are hidden: only its scratch folder means
// anything there; with the orb the place's default above, the whole group goes, as the same choice twice. The words are Pi's, so they are marked and their style (`button.module.css`) shows ours
// in their place, by the names Pi puts on the rows.

import { messages as sessions } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { MACHINE } from "./contract.ts";
import { messages } from "./messages.ts";

const MENU = "[data-command-menu]";

export function MenuWords() {
	const said = useMessages(sessions).t;
	const { t } = useMessages(messages);
	const row = said("folderAtMachine", said("scratchFolder"), MACHINE);
	const hint = t("newEach");
	const onOrb = said("folderOnMachine", MACHINE);
	const home = said("home");
	const browse = said("browse");
	useEffect(() => {
		const hide = () => {
			for (const group of document.querySelectorAll<HTMLElement>(`${MENU} [data-command-group]`)) {
				if (group.firstElementChild?.textContent !== onOrb) continue;
				// With the orb as the place's default above, its scratch folder is the same choice twice.
				if (document.querySelector(`${MENU} [data-command-row=${CSS.escape(row)}]`) !== null) {
					group.dataset.tungOrbAway = "";
					continue;
				}
				for (const name of [home, browse]) {
					const found = group.querySelector<HTMLElement>(`[data-command-row=${CSS.escape(name)}]`);
					if (found !== null) found.dataset.tungOrbAway = "";
				}
			}
		};
		const mark = () => {
			const found = document.querySelector<HTMLElement>(`${MENU} [data-command-row=${CSS.escape(row)}]`);
			const label = found?.querySelector<HTMLElement>("[data-command-label]");
			if (found === null || found === undefined || label === null || label === undefined) return;
			if (label.dataset.tungJustOrb === MACHINE) return;
			// The words themselves are as small as can be, so what stands for them keeps their size.
			label.style.setProperty("--tung-orb-size", getComputedStyle(label).fontSize);
			label.dataset.tungJustOrb = MACHINE;
			label.dataset.tungOrbHint = hint;
			const heading = found.closest("[data-command-group]")?.firstElementChild as HTMLElement | null | undefined;
			if (heading === null || heading === undefined || heading.textContent === null) return;
			heading.style.setProperty("--tung-orb-size", getComputedStyle(heading).fontSize);
			heading.dataset.tungOrbHeading = t("placeDefault", heading.textContent);
		};
		const seen = new MutationObserver(() => {
			if (document.querySelector(MENU) === null) return;
			mark();
			hide();
		});
		seen.observe(document.body, { childList: true, subtree: true });
		return () => seen.disconnect();
	}, [row, hint, t, onOrb, home, browse]);
	return null;
}
