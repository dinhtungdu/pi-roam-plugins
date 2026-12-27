// Whether a phone's bar at its foot is there. In a chat it isn't, as the chat has a row of its own there: what is left of it is the
// character of the app, in that row (`way-out.tsx`), which brings it up in the row's place. Said on the page's root too, as the page's
// height hangs on it (`dock.module.css`).
import { Shared } from "./shared.ts";

/** `away`: a chat is shown; `up`: called up over the chat's row. */
export type Bar = "here" | "away" | "up";

const bar = new Shared<Bar>("here");

export const useBar = (): Bar => bar.use();
export const barNow = (): Bar => bar.now;

export function setBar(next: Bar): void {
	bar.set(next);
	if (next === "here") delete document.documentElement.dataset.studioBar;
	else document.documentElement.dataset.studioBar = next;
}
