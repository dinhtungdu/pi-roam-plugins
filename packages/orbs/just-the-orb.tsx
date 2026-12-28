// The start screen's sentence with Amp Orb picked: "in Amp Orb", not "in a scratch folder at Amp Orb", as there is no folder to
// speak of. The words are Pi's, so they are marked and their style (`button.module.css`) shows the machine's name in their
// place. Drawn only where a session is begun.
import { useEffect } from "react";
import { MACHINE } from "./contract.ts";

const PILL = "[data-coding-start-places] [data-sessions-location]";

export function JustTheOrb() {
	useEffect(() => {
		const mark = () => {
			for (const pill of document.querySelectorAll<HTMLElement>(PILL)) {
				const words = pill.querySelector<HTMLElement>(":scope > span");
				if (words === null) continue;
				if (words.textContent?.endsWith(MACHINE) !== true) words.removeAttribute("data-tung-just-orb");
				else if (words.dataset.tungJustOrb !== MACHINE) {
					// The words themselves are as small as can be, so what stands for them has the pill's size.
					words.style.setProperty("--tung-orb-size", getComputedStyle(pill).fontSize);
					words.dataset.tungJustOrb = MACHINE;
				}
			}
		};
		mark();
		const places = document.querySelector("[data-coding-start-places]");
		if (places === null) return;
		const seen = new MutationObserver(mark);
		seen.observe(places, { childList: true, characterData: true, subtree: true });
		return () => seen.disconnect();
	}, []);
	return null;
}
