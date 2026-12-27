// He is called to be asked: with a mouse and keys the cursor is in his message box as soon as there is one, whether it was ready at
// once or comes a moment later, is drawn anew, or something on the page takes the cursor meanwhile. Until the person does something.
import { type RefObject, useEffect } from "react";

/** By then all is drawn that will be. */
const HOLDS_MS = 2_500;

export function useReadyToWrite(panel: RefObject<HTMLElement | null>, ready: boolean): void {
	useEffect(() => {
		const root = panel.current;
		if (!ready || root === null || !matchMedia("(pointer: fine)").matches) return;
		const put = () => {
			const box = root.querySelector<HTMLElement>("[data-message]");
			if (box !== null && document.activeElement !== box) box.focus({ preventScroll: true });
		};
		const drawn = new MutationObserver(put);
		// Once the page has settled whom it gives the cursor to.
		const taken = () => queueMicrotask(put);
		const end = () => {
			drawn.disconnect();
			clearTimeout(timer);
			document.removeEventListener("focusin", taken);
			for (const act of ["pointerdown", "keydown"]) removeEventListener(act, end, true);
		};
		const timer = setTimeout(end, HOLDS_MS);
		drawn.observe(root, { childList: true, subtree: true });
		document.addEventListener("focusin", taken);
		for (const act of ["pointerdown", "keydown"]) addEventListener(act, end, true);
		put();
		return end;
	}, [panel, ready]);
}
