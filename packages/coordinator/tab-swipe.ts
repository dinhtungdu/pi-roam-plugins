// On a phone the tabs' pages go sideways under the thumb, as a phone's own tabs do: left to the next tab, right to the
// one before. Let go past a third of the way or flung, the page goes on and the next comes in from the other side; else
// it goes back. Past the first and the last tab it only gives a little. Not from the screen's very edges (the system's
// Back), nor over what drags, or scrolls that way by itself, nor while text is selected.
// Smooth: a move writes one transform, once a frame, and nothing is rendered until the page has gone.

import { useEffect, useRef } from "react";

/** px before a move is a swipe or not, and the steepest a swipe goes, in degrees. */
const DECIDE = 8;
const ANGLE = 30;
/** px at each side left to the system. */
const EDGE = 24;
/** The share of the width past which a swipe goes on, and the speed, in px/ms, at which a fling does. */
const GOES = 1 / 3;
const FLING = 0.3;
/** How much less a page moves past the ends. */
const GIVES = 0.25;
const SETTLE = "cubic-bezier(0.2, 0.8, 0.4, 1)";
const SLOWEST = 280;
const FASTEST = 120;
const OWN_DRAG = "input, textarea, select, [contenteditable=''], [contenteditable='true']";

/** Whether `target` or an element above it, up to `root`, drags by itself, or scrolls the way the finger `goes`. */
function takesItself(target: Element, root: Element, goes: 1 | -1): boolean {
	if (target.closest(OWN_DRAG) !== null) return true;
	for (let element: Element | null = target; element !== null && element !== root; element = element.parentElement) {
		const style = getComputedStyle(element);
		if (style.touchAction === "none") return true;
		if (style.overflowX !== "auto" && style.overflowX !== "scroll") continue;
		const left = element.scrollWidth - element.clientWidth - element.scrollLeft;
		if (goes === 1 ? left > 0.5 : element.scrollLeft > 0.5) return true;
	}
	return false;
}

export type TabSwipe = {
	/** Whether a swipe may begin: a tab's page is shown. */
	readonly on: boolean;
	/** Whether there is a tab `by` away. */
	readonly has: (by: 1 | -1) => boolean;
	/** Shows the tab `by` away. */
	readonly go: (by: 1 | -1) => void;
};

/** Lets `pages`, the element the tabs' pages are in, be swiped between them. */
export function useTabSwipe(pages: HTMLElement | null, swipe: TabSwipe): void {
	const now = useRef(swipe);
	now.current = swipe;
	useEffect(() => {
		const root = pages;
		if (root === null) return;
		let touch: { id: number; x: number; y: number; taken: boolean; at: number; samples: { x: number; t: number }[] };
		let live = false;
		let frame = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;
		// A touch stays on its first target even when a render takes it out (the chat replacing its rows), and its
		// moves and release then no longer reach the window: they are heard on the target too, as Pi's own drags do.
		let target: Element | undefined;
		const passive = { passive: true } as const;
		const detached = (event: Event) => {
			if (target?.isConnected !== false || !(event instanceof TouchEvent)) return;
			if (event.type === "touchmove") moved(event);
			else ended();
		};
		const forget = () => {
			target?.removeEventListener("touchmove", detached);
			target?.removeEventListener("touchend", detached);
			target?.removeEventListener("touchcancel", detached);
			target = undefined;
		};
		const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
		const paint = () => {
			frame = 0;
			root.style.transition = "none";
			root.style.transform = `translateX(${touch.at}px)`;
		};
		const clear = () => {
			root.style.removeProperty("transform");
			root.style.removeProperty("transition");
		};
		/** Moves to `x` in `ms`, then does `then`. */
		const slide = (x: number, ms: number, then: () => void) => {
			root.style.transition = `transform ${ms}ms ${SETTLE}`;
			root.style.transform = `translateX(${x}px)`;
			clearTimeout(timer);
			timer = setTimeout(then, ms);
		};
		const began = (event: TouchEvent) => {
			const first = event.touches[0];
			live = false;
			forget();
			if (!now.current.on || event.touches.length > 1 || first === undefined || timer !== undefined) return;
			if (!(event.target instanceof Node) || !root.contains(event.target)) return;
			if (first.clientX < EDGE || first.clientX > innerWidth - EDGE) return;
			touch = {
				id: first.identifier,
				x: first.clientX,
				y: first.clientY,
				taken: false,
				at: 0,
				samples: [{ x: 0, t: event.timeStamp }],
			};
			live = true;
			target = event.target instanceof Element ? event.target : undefined;
			target?.addEventListener("touchmove", detached, { passive: false });
			target?.addEventListener("touchend", detached, passive);
			target?.addEventListener("touchcancel", detached, passive);
		};
		const moved = (event: TouchEvent) => {
			const found = live ? [...event.changedTouches].find(({ identifier }) => identifier === touch.id) : undefined;
			if (found === undefined) return;
			const dx = found.clientX - touch.x;
			if (!touch.taken) {
				const dy = found.clientY - touch.y;
				if (Math.hypot(dx, dy) < DECIDE) return;
				const steep = Math.abs(dy) > Math.abs(dx) * Math.tan((ANGLE * Math.PI) / 180);
				const target = event.target instanceof Element ? event.target : root;
				if (steep || takesItself(target, root, dx < 0 ? 1 : -1) || document.getSelection()?.isCollapsed === false) {
					live = false;
					return;
				}
				touch.taken = true;
				touch.x = found.clientX;
				if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
			}
			if (event.cancelable) event.preventDefault();
			const along = found.clientX - touch.x;
			touch.at = now.current.has(along < 0 ? 1 : -1) ? along : along * GIVES;
			touch.samples.push({ x: along, t: event.timeStamp });
			while (touch.samples.length > 2 && event.timeStamp - (touch.samples[0]?.t ?? 0) > 100) touch.samples.shift();
			if (frame === 0) frame = requestAnimationFrame(paint);
		};
		const ended = () => {
			forget();
			if (!live) return;
			live = false;
			if (!touch.taken) return;
			cancelAnimationFrame(frame);
			frame = 0;
			const width = root.clientWidth;
			const first = touch.samples[0];
			const last = touch.samples.at(-1);
			const speed = first && last && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
			const by: 1 | -1 = touch.at < 0 ? 1 : -1;
			const flung = by === 1 ? speed < -FLING : speed > FLING;
			const goes = now.current.has(by) && (Math.abs(touch.at) > width * GOES || flung);
			const left = goes ? width - Math.abs(touch.at) : Math.abs(touch.at);
			const ms = Math.round(
				Math.min(SLOWEST, Math.max(FASTEST, Math.abs(speed) > 0 ? left / Math.abs(speed) : SLOWEST)),
			);
			if (!goes)
				return slide(0, ms, () => {
					timer = undefined;
					clear();
				});
			if (still()) {
				clear();
				return now.current.go(by);
			}
			slide(-by * width, ms, () => {
				now.current.go(by);
				// The next page comes in from the side the finger left, once it is drawn.
				requestAnimationFrame(() => {
					root.style.transition = "none";
					root.style.transform = `translateX(${by * width * 0.3}px)`;
					requestAnimationFrame(() =>
						slide(0, FASTEST * 1.5, () => {
							timer = undefined;
							clear();
						}),
					);
				});
			});
		};
		// On the window: a touch's events go to the element it began on, which a render may have taken out meanwhile.
		addEventListener("touchstart", began, passive);
		addEventListener("touchmove", moved, { passive: false });
		addEventListener("touchend", ended, passive);
		addEventListener("touchcancel", ended, passive);
		return () => {
			removeEventListener("touchstart", began);
			removeEventListener("touchmove", moved);
			removeEventListener("touchend", ended);
			removeEventListener("touchcancel", ended);
			forget();
			cancelAnimationFrame(frame);
			clearTimeout(timer);
			clear();
		};
	}, [pages]);
}
