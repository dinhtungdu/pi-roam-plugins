// The words selected on the page as he is called, to go in his message box as a quote.
import { SELECTED_MAX } from "./contract.ts";

/** The words selected on the page, outside of his own panel. */
export function selectedNow(): string {
	const selection = getSelection();
	const at = selection?.anchorNode;
	const element = at instanceof Element ? at : at?.parentElement;
	if (!selection || element?.closest("[data-assistant-panel]")) return "";
	return selection.toString().trim().slice(0, SELECTED_MAX);
}
