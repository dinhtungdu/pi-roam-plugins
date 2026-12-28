// Choosing "Amp Orb" in Pi's picker is the whole choice: an orb is new for each session, so a folder on it means nothing.
// Pi asks for one on every machine, and has no way to say otherwise. So once the row is pressed, its next page's "Scratch
// folder" is pressed too, by the names Pi puts on the menu's rows. Where that finds nothing, the person sees that page.

import { messages as sessions } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { MACHINE } from "./contract.ts";

const MENU = "[data-command-menu]";
/** How long the next page may take to come. */
const PATIENCE_MS = 3000;
const rowOf = (name: string) => document.querySelector<HTMLElement>(`${MENU} [data-command-row=${CSS.escape(name)}]`);

export function OnePress() {
	const { t } = useMessages(sessions);
	const scratch = t("scratchFolder");
	useEffect(() => {
		let watching: number | undefined;
		// Enter on a row is a click as well.
		const pressed = (event: MouseEvent) => {
			const row = event.target instanceof Element ? event.target.closest(`${MENU} [data-command-continue]`) : null;
			if (row?.getAttribute("data-command-row") !== MACHINE) return;
			const until = Date.now() + PATIENCE_MS;
			const look = () => {
				watching = undefined;
				if (document.querySelector(MENU) === null || Date.now() > until) return;
				// Its own row goes once its page is there: until then the scratch folder shown is another machine's.
				const next = rowOf(MACHINE) === null ? rowOf(scratch) : null;
				if (next !== null) next.click();
				else watching = requestAnimationFrame(look);
			};
			if (watching !== undefined) cancelAnimationFrame(watching);
			watching = requestAnimationFrame(look);
		};
		document.addEventListener("click", pressed, true);
		return () => {
			document.removeEventListener("click", pressed, true);
			if (watching !== undefined) cancelAnimationFrame(watching);
		};
	}, [scratch]);
	return null;
}
