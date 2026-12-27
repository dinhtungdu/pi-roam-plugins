// What the person has in front of them, read from the page as they call him or go on with him open.
import { type Looking, SELECTED_MAX } from "./contract.ts";

/** The words selected on the page, outside of his own panel. */
export function selectedNow(): string {
	const selection = getSelection();
	const at = selection?.anchorNode;
	const element = at instanceof Element ? at : at?.parentElement;
	if (!selection || element?.closest("[data-assistant-panel]")) return "";
	return selection.toString().trim().slice(0, SELECTED_MAX);
}

export function lookingNow(session: string, name: string, selected: string): Looking {
	return {
		address: (location.pathname + location.search).slice(0, 2_000),
		title: (name || document.title).slice(0, 300),
		session,
		selected,
	};
}
