// On a phone the list of sessions lies still under the page's pane, between Pi's bar and the bottom bar, and the pane
// slides off it to the right, as a desktop's sidebar opens beside its panes. Pi draws the list as a drawer over the
// page; here it is held still (`slide.module.css`) and the pane moves instead:
// - opening or closing by a press (☰, a tap on the pane, Back), by its own transition;
// - swiped open from the chat, with the finger, by Pi's swipe, whose place it writes on the drawer and this copies as
//   it is written, so both move in the same frame;
// - swiped closed from anywhere on the screen, with the finger, by the swipe here (Elanor's own, on the drawer only, is
//   turned off). Let go past half way or flung, it closes; else it goes back.
import { useEffect } from "react";
import "./slide.module.css";

const LIST = "[data-coding-drawer-kept]";
const PANE = "[data-frame] > main";
const OPEN = "[data-coding-drawer][data-open]:not([data-ending-style])";
const UNDER = "data-studio-under";
const TAPS = ["pointerdown", "mousedown", "click"] as const;
/** Movement (px) before a touch is a swipe or a scroll, and the steepest angle (degrees) that is a swipe: Pi's own. */
const DECIDE = 6;
const ANGLE = 35;
/** px/ms: a release this fast toward closed closes, wherever the pane is (Pi's swipe's). */
const FLING = 0.3;
/** How it settles from where the finger left it: Pi's swipe's ease-out, at most this long (ms) for the whole way. */
const SETTLE = "cubic-bezier(0.2, 0.8, 0.4, 1)";
const SLOWEST = 320;
const FASTEST = 120;
const phone = () => matchMedia("(width < 48rem)").matches;

/** Where Pi's swipe has the drawer, in px from open (negative toward closed), or undefined if it moves nothing. */
function swiped(list: HTMLElement, width: number): number | undefined {
	// An inline transform, in px while dragged, in % as it is put back.
	const pi = /translateX\((-?[\d.]+)(px|%)\)/.exec(list.style.transform);
	if (pi === null) return undefined;
	return pi[2] === "%" ? (Number(pi[1]) / 100) * width : Number(pi[1]);
}

/** The close swipe under way: where the touch began, and where it was lately, for its speed. */
type Swipe = { id: number; x: number; y: number; taken: boolean; at: number; samples: { x: number; t: number }[] };

export function SlideOver() {
	useEffect(() => {
		let list: HTMLElement | null = null;
		/** The list's width, read as it shows, so a move reads no layout. */
		let width = 0;
		/** While the close swipe moves the pane or settles it, the pane is its alone. */
		let swipe: Swipe | undefined;
		let settling: ReturnType<typeof setTimeout> | undefined;
		const pane = () => document.querySelector<HTMLElement>(PANE);
		const clear = (element: HTMLElement | null) => {
			element?.style.removeProperty("transform");
			element?.style.removeProperty("transition");
		};
		/** Laid between the bars, also while it is closed, so it never shows a frame over them as it opens. */
		const place = () => {
			const shown = pane();
			if (list === null || shown === null || !phone()) {
				list?.removeAttribute(UNDER);
				list?.removeAttribute("data-base-ui-swipe-ignore");
				return;
			}
			const { top, height } = shown.getBoundingClientRect();
			const from = list.parentElement?.getBoundingClientRect().top ?? 0;
			const at = { top: `${top - from}px`, height: `${height}px`, left: `${shown.offsetLeft}px` };
			for (const [name, value] of Object.entries(at))
				if (list.style.getPropertyValue(name) !== value) list.style.setProperty(name, value);
			list.setAttribute(UNDER, "");
			// Its own swipe would move it; the one here moves the pane.
			list.setAttribute("data-base-ui-swipe-ignore", "all");
			width = list.offsetWidth || width;
		};
		const follow = () => {
			if (list === null || !list.hasAttribute(UNDER) || swipe !== undefined || settling !== undefined) return;
			if (list.hidden) return clear(pane());
			if (width === 0) width = list.offsetWidth;
			const at = swiped(list, width);
			const shown = pane();
			if (shown === null) return;
			if (at === undefined) return clear(shown);
			shown.style.transition = list.style.transition.replace(/,?\s*opacity[^,]*/, "") || "none";
			shown.style.transform = `translateX(${Math.max(0, width + at)}px)`;
		};
		const moved = new MutationObserver((records) => {
			if (records.some(({ attributeName }) => attributeName === "hidden")) place();
			follow();
		});
		const watch = () => {
			const found = document.querySelector<HTMLElement>(LIST);
			if (found === list) return;
			moved.disconnect();
			list = found;
			if (found !== null) moved.observe(found, { attributes: true, attributeFilter: ["style", "hidden"] });
			place();
			follow();
		};
		const changed = new MutationObserver(watch);
		changed.observe(document.body, { subtree: true, childList: true });
		watch();
		const resized = () => {
			place();
			follow();
		};
		addEventListener("resize", resized);

		// The close swipe.
		const began = (event: TouchEvent) => {
			const touch = event.touches[0];
			if (event.touches.length > 1 || touch === undefined || !phone() || document.querySelector(OPEN) === null) {
				swipe = undefined;
				return;
			}
			if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable='true']"))
				return;
			const t = event.timeStamp;
			swipe = {
				id: touch.identifier,
				x: touch.clientX,
				y: touch.clientY,
				taken: false,
				at: 0,
				samples: [{ x: 0, t }],
			};
		};
		const dragged = (event: TouchEvent) => {
			const touch = [...event.changedTouches].find(({ identifier }) => identifier === swipe?.id);
			const shown = pane();
			if (swipe === undefined || touch === undefined || shown === null) return;
			const dx = touch.clientX - swipe.x;
			if (!swipe.taken) {
				const dy = touch.clientY - swipe.y;
				if (Math.hypot(dx, dy) < DECIDE) return;
				// Up, down or to the right: the list's scroll, or nothing.
				if (dx >= 0 || Math.abs(dy) > Math.abs(dx) * Math.tan((ANGLE * Math.PI) / 180) || !event.cancelable) {
					swipe = undefined;
					return;
				}
				swipe.taken = true;
				swipe.x = touch.clientX;
				clearTimeout(settling);
				settling = undefined;
				width = list?.offsetWidth || width;
			}
			event.preventDefault();
			event.stopPropagation();
			const along = touch.clientX - swipe.x;
			swipe.at = Math.min(0, Math.max(-width, along));
			swipe.samples.push({ x: along, t: event.timeStamp });
			while (swipe.samples.length > 2 && event.timeStamp - (swipe.samples[0]?.t ?? 0) > 100) swipe.samples.shift();
			shown.style.transition = "none";
			shown.style.transform = `translateX(${width + swipe.at}px)`;
		};
		const ended = (event: TouchEvent) => {
			const current = swipe;
			if (current === undefined || ![...event.changedTouches].some(({ identifier }) => identifier === current.id))
				return;
			swipe = undefined;
			const shown = pane();
			if (!current.taken || shown === null) return;
			const first = current.samples[0];
			const last = current.samples.at(-1);
			const speed =
				event.type === "touchcancel" || first === undefined || last === undefined || last.t <= first.t
					? 0
					: (last.x - first.x) / (last.t - first.t);
			const closing = event.type !== "touchcancel" && (speed < -FLING || -current.at > width / 2);
			const left = closing ? width + current.at : -current.at;
			const toward = closing ? -speed : speed;
			const slow = FASTEST + ((SLOWEST - FASTEST) * left) / Math.max(width, 1);
			// It goes on at the finger's speed, or takes its time over the distance left.
			const duration = Math.round(toward > 0 ? Math.min(slow, Math.max(FASTEST, (4 * left) / toward)) : slow);
			shown.style.transition = `transform ${duration}ms ${SETTLE}`;
			shown.style.transform = `translateX(${closing ? 0 : width}px)`;
			if (closing) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
			// Handed back to the style sheet once there, which has it at the same place.
			settling = setTimeout(() => {
				settling = undefined;
				clear(pane());
			}, duration);
		};
		const touches = { capture: true, passive: false };
		addEventListener("touchstart", began, { capture: true, passive: true });
		addEventListener("touchmove", dragged, touches);
		addEventListener("touchend", ended, { capture: true, passive: true });
		addEventListener("touchcancel", ended, { capture: true, passive: true });

		// The pane lies over Pi's dimming, which closed the list on a tap: a tap on the pane closes it, and does
		// nothing else.
		const tapped = (event: Event) => {
			if (!phone() || document.querySelector(OPEN) === null) return;
			if (!(event.target instanceof Element) || event.target.closest(PANE) === null) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.type === "click")
				document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		};
		for (const type of TAPS) addEventListener(type, tapped, { capture: true });
		return () => {
			for (const type of TAPS) removeEventListener(type, tapped, { capture: true });
			removeEventListener("touchstart", began, { capture: true });
			removeEventListener("touchmove", dragged, touches);
			removeEventListener("touchend", ended, { capture: true });
			removeEventListener("touchcancel", ended, { capture: true });
			changed.disconnect();
			moved.disconnect();
			removeEventListener("resize", resized);
			clearTimeout(settling);
			list?.removeAttribute(UNDER);
			list?.removeAttribute("data-base-ui-swipe-ignore");
			for (const name of ["top", "height", "left"]) list?.style.removeProperty(name);
			clear(pane());
		};
	}, []);
	return null;
}
