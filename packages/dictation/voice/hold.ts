// One button for two things: a press does the first, and a press that rests on it the second, as soon as it has rested
// long enough. The button shows that it is held before that, so a finger lifted in time still does the first.
import { type MouseEvent, type PointerEvent, useEffect, useRef, useState } from "react";

/** As long as every hold in Tung's Pi (`docs/look.md`). */
export const HOLD_MS = 450;
/** A press as short as most is over by now, and nothing changed under it. */
const SHOWN_MS = 160;
/** A finger that goes further than this isn't holding. */
const STRAYS = 12;

export function useHold(press: () => void, hold: (() => void) | undefined) {
	const [pressed, setPressed] = useState(false);
	const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
	const from = useRef<{ readonly x: number; readonly y: number }>(undefined);
	/** It was held: the click that may come as it is let go is no press. */
	const held = useRef(false);
	const latest = useRef(hold);
	latest.current = hold;
	const over = () => {
		for (const timer of timers.current.splice(0)) clearTimeout(timer);
		from.current = undefined;
		setPressed(false);
	};
	useEffect(
		() => () => {
			for (const timer of timers.current) clearTimeout(timer);
		},
		[],
	);
	return {
		pressed,
		onClick: () => {
			if (held.current) held.current = false;
			else press();
		},
		onPointerDown: (event: PointerEvent) => {
			over();
			held.current = false;
			if (hold === undefined || event.button !== 0 || !event.isPrimary) return;
			from.current = { x: event.clientX, y: event.clientY };
			timers.current = [
				setTimeout(() => setPressed(true), SHOWN_MS),
				setTimeout(() => {
					over();
					held.current = true;
					navigator.vibrate?.(10);
					latest.current?.();
				}, HOLD_MS),
			];
		},
		onPointerMove: (event: PointerEvent) => {
			const at = from.current;
			if (at !== undefined && Math.hypot(event.clientX - at.x, event.clientY - at.y) > STRAYS) over();
		},
		onPointerUp: over,
		onPointerLeave: over,
		onPointerCancel: over,
		// A phone's own long press would take the finger away.
		onContextMenu: (event: MouseEvent) => {
			if (hold !== undefined) event.preventDefault();
		},
	};
}
