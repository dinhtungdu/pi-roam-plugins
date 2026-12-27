// Where an assistant's popup stands on a phone: out of his face, wherever that is, over it or under it, and clear of the bar he stands in.
// While the keyboard is up he is gone behind it, and the popup takes what is left of the screen.
import { type CSSProperties, type RefObject, useEffect, useLayoutEffect, useState } from "react";

/** Between the popup and the screen's edges, and between it and him, where its tail is. */
export const EDGE = 8;
const TAIL = 9;
/** More than a browser's own bar coming and going, less than any keyboard. */
const KEYBOARD = 150;
/** A bar at the foot has moved by then. */
const SETTLED_MS = 320;

/** `over`: it stands over him. */
export type Side = "over" | "under";

/** Which side of him there is room on. */
export function useSide(him: RefObject<HTMLElement | null>): Side {
	const [side, setSide] = useState<Side>("under");
	useLayoutEffect(() => {
		const box = him.current?.getBoundingClientRect();
		// Out of sight, behind a keyboard, he is where he was.
		if (box === undefined || box.height === 0) return;
		setSide(box.top > innerHeight / 2 ? "over" : "under");
	});
	return side;
}

export type Place = {
	readonly popup: CSSProperties;
	readonly tail: CSSProperties | undefined;
	/** What is behind it, up to the bar he stands in: that stays in use. */
	readonly veil: CSSProperties;
};

/** Followed while `open`. */
export function usePlace(him: RefObject<HTMLElement | null>, side: Side, open: boolean): Place | undefined {
	const [place, setPlace] = useState<Place>();
	useLayoutEffect(() => {
		if (!open) return;
		const viewport = window.visualViewport;
		let tallest = 0;
		let kept: DOMRect | undefined;
		const measure = () => {
			const [top, seen] = [viewport?.offsetTop ?? 0, viewport?.height ?? innerHeight];
			tallest = Math.max(tallest, seen);
			const box = him.current?.getBoundingClientRect();
			if (box !== undefined && box.height > 0) kept = box;
			const typing = seen < tallest - KEYBOARD;
			if (typing || kept === undefined)
				return setPlace({
					popup: { top: top + EDGE, bottom: Math.max(0, innerHeight - top - seen) + EDGE },
					tail: undefined,
					veil: { inset: 0 },
				});
			const at = Math.round(kept.left + kept.width / 2);
			const from = `${at - EDGE}px`;
			if (side === "over") {
				const foot = innerHeight - kept.top;
				setPlace({
					popup: { bottom: foot + TAIL, transformOrigin: `${from} calc(100% + ${TAIL}px)` },
					tail: { bottom: foot + 1, left: at - TAIL },
					veil: { inset: `0 0 ${foot}px` },
				});
			} else
				setPlace({
					popup: { top: kept.bottom + TAIL, transformOrigin: `${from} -${TAIL}px` },
					tail: { top: kept.bottom + 1, left: at - TAIL },
					veil: { inset: `${kept.bottom}px 0 0` },
				});
		};
		let settled: ReturnType<typeof setTimeout> | undefined;
		// And once the bar he stands in has come back up from behind a keyboard.
		const moved = () => {
			measure();
			clearTimeout(settled);
			settled = setTimeout(measure, SETTLED_MS);
		};
		measure();
		addEventListener("resize", moved);
		viewport?.addEventListener("resize", moved);
		viewport?.addEventListener("scroll", moved);
		return () => {
			clearTimeout(settled);
			removeEventListener("resize", moved);
			viewport?.removeEventListener("resize", moved);
			viewport?.removeEventListener("scroll", moved);
		};
	}, [him, side, open]);
	return place;
}

/** How long it takes to go back into him, as in the style sheet. */
const GOES_MS = 180;

/** Whether it is on the page: until it has gone, after `open` ended. */
export function useThere(open: boolean): boolean {
	const [there, setThere] = useState(open);
	useEffect(() => {
		if (open) return setThere(true);
		const timer = setTimeout(() => setThere(false), GOES_MS);
		return () => clearTimeout(timer);
	}, [open]);
	return open || there;
}
