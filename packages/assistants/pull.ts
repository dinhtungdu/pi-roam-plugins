// On a phone his popup is pulled down by its title bar: it follows the finger, and let go far enough down, or with a flick, it closes.
// Where it was let go stays on it as `translate`, so its way back into him (`shrink` in the style sheet) starts from there.
import { type PointerEvent, type RefObject, useLayoutEffect, useRef } from "react";

/** A press on a button in the bar moves less than this. */
const SLOP = 8;
/** Let go this far down it closes. */
const FAR = 110;
/** A flick, in pixels a millisecond, over the last moment before the finger let go. */
const FLICK = 0.5;
const LAST_MS = 80;

type Pull = {
	readonly pointer: number;
	readonly from: number;
	pulls: boolean;
	seen: { readonly at: number; readonly y: number }[];
};

/** What the title bar listens to. `goes`: the popup is on its way back into him. */
export function usePull(panel: RefObject<HTMLElement | null>, on: boolean, goes: boolean, close: () => void) {
	const pull = useRef<Pull>(undefined);
	const put = (by: number | undefined) => {
		const { current } = panel;
		if (current === null) return;
		current.toggleAttribute("data-pulled", by !== undefined);
		current.style.translate = by === undefined ? "" : `0 ${by}px`;
	};
	// Called again while it still went, it stands where it belongs.
	useLayoutEffect(() => {
		if (goes) return;
		panel.current?.removeAttribute("data-pulled");
		panel.current?.style.removeProperty("translate");
	}, [goes, panel]);
	if (!on) return {};
	return {
		onPointerDown: ({ isPrimary, button, pointerId, clientY, timeStamp }: PointerEvent) => {
			if (!isPrimary || button !== 0) return;
			pull.current = { pointer: pointerId, from: clientY, pulls: false, seen: [{ at: timeStamp, y: clientY }] };
		},
		onPointerMove: ({ currentTarget, pointerId, clientY, timeStamp }: PointerEvent) => {
			const now = pull.current;
			if (now?.pointer !== pointerId) return;
			const by = clientY - now.from - SLOP;
			if (!now.pulls) {
				if (by <= 0) return;
				now.pulls = true;
				// From here on it is no press of the button it began on.
				currentTarget.setPointerCapture(pointerId);
			}
			now.seen = [...now.seen.filter(({ at }) => timeStamp - at <= LAST_MS), { at: timeStamp, y: clientY }];
			put(Math.max(0, by));
		},
		onPointerUp: ({ pointerId, clientY, timeStamp }: PointerEvent) => {
			const now = pull.current;
			if (now?.pointer !== pointerId) return;
			pull.current = undefined;
			if (!now.pulls) return;
			const first = now.seen.find(({ at }) => timeStamp - at <= LAST_MS);
			const speed = first === undefined ? 0 : (clientY - first.y) / Math.max(1, timeStamp - first.at);
			const by = clientY - now.from - SLOP;
			if (by > 0 && (by > FAR || speed > FLICK)) close();
			else put(undefined);
		},
		onPointerCancel: ({ pointerId }: PointerEvent) => {
			if (pull.current?.pointer !== pointerId) return;
			pull.current = undefined;
			put(undefined);
		},
	};
}
