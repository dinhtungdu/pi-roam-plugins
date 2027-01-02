// On a phone the list of sessions lies still under the page's pane, between Pi's bar and the bottom bar, and the pane
// slides off it to the right, as a desktop's sidebar opens beside its panes. Pi draws the list as a drawer over the
// page; here it is held still (`slide.module.css`) and the pane moves instead:
// - by a press (☰, a tap on the pane, Back), by its own transition;
// - by a swipe, under the thumb: right from the chat to open, left anywhere to close. Let go past half way or flung,
//   it goes on; else it goes back.
// Smooth as a phone's own: a move writes one transform, once a frame, on a pane that has a layer of its own, and the
// list stays laid out while it is closed, so nothing is built while the thumb moves. Pi's own swipe from the chat
// still opens the drawer (its sheet, for Back) by the same rule; only where it puts the drawer is not shown. Elanor's
// swipe on the drawer is turned off.
import { reportError } from "@earendil-works/pi-roam/v1";
import { useEffect } from "react";
import "./slide.module.css";

const LIST = "[data-coding-drawer-kept]";
const PANE = "[data-frame] > main";
const OPEN = "[data-coding-drawer][data-open]:not([data-ending-style])";
const UNDER = "data-studio-under";
const SHOWN = "data-studio-shown";
/** The same two states on the page's root, for the style sheet: a `:root:has()` there restyled the whole page at each. */
const PAGE_SHOWN = "data-studio-list-shown";
const PAGE_OPEN = "data-studio-list-open";
const TAPS = ["pointerdown", "mousedown", "click"] as const;
/** Pi's swipe's, so both take the same touches and end the same way (coding/drawer-swipe.ts, drag-gesture.ts). */
const DECIDE = 6;
const ANGLE = 35;
const EDGE = 48;
const SHOW = 24;
const FLING = 0.3;
const SETTLE = "cubic-bezier(0.2, 0.8, 0.4, 1)";
const SLOWEST = 320;
const FASTEST = 120;
const OWN_DRAG = "input, textarea, select, [contenteditable=''], [contenteditable='true']";
const phone = () => matchMedia("(width < 48rem)").matches;

// TEMPORARY: what a swipe decides on a real phone, where the pane stopped following the thumb (2 Jan 2027).
let probeSent = 0;
let probe: string[] = [];
let probeOpen = false;
const note = (line: string) => {
	if (probe.length < 60) probe.push(`${Math.round(performance.now()) % 100000} ${line}`);
};
const sendProbe = () => {
	const lines = probe;
	probe = [];
	const was = probeOpen;
	setTimeout(() => {
		const now = document.querySelector(OPEN) !== null;
		if ((lines.length < 3 && was === now) || probeSent >= 6) return;
		probeSent++;
		reportError("tung.studio swipe probe", new Error(JSON.stringify({ ua: navigator.userAgent, was, now, lines })));
	}, 500);
};

/** Whether a horizontal scroller under the finger can still scroll the way a right swipe pushes it. */
function scrollerTakes(target: Element, root: Element): boolean {
	for (let element: Element | null = target; element !== null && element !== root; element = element.parentElement) {
		if (element.scrollWidth - element.clientWidth < 1) continue;
		const overflow = getComputedStyle(element).overflowX;
		if ((overflow === "auto" || overflow === "scroll") && Math.abs(element.scrollLeft) > 0.5) return true;
	}
	return false;
}

/** Whether `target` or an element above it handles its own drags. */
function ownsDrags(target: Element): boolean {
	for (let element: Element | null = target; element !== null; element = element.parentElement)
		if (getComputedStyle(element).touchAction === "none") return true;
	return false;
}

/** A swipe under way: where it began, whether it opens, where it was lately (for its speed). */
type Swipe = {
	id: number;
	x: number;
	y: number;
	opens: boolean;
	taken: boolean;
	/** px the pane is from where it began: positive opening, negative closing. */
	at: number;
	samples: { x: number; t: number }[];
};

export function SlideOver() {
	useEffect(() => {
		let list: HTMLElement | null = null;
		/** The list's width, read as it is placed, so a move reads no layout. */
		let width = 0;
		let swipe: Swipe | undefined;
		let frame = 0;
		let settling: ReturnType<typeof setTimeout> | undefined;
		const pane = () => document.querySelector<HTMLElement>(PANE);
		/** Whether Coding is shown: kept for later, its list is still on the page, hidden with it (Activity). */
		const here = () => list?.parentElement?.checkVisibility() === true;
		const clear = (element: HTMLElement | null) => {
			element?.style.removeProperty("transform");
			element?.style.removeProperty("transition");
		};
		/** Whether the list is seen: open, or a swipe or a settle shows it; and whether Pi has it open. */
		const mark = () => {
			const shown = here() && (!list?.hidden || swipe?.taken === true || settling !== undefined);
			list?.toggleAttribute(SHOWN, shown);
			const root = document.documentElement;
			if (root.hasAttribute(PAGE_SHOWN) !== shown) root.toggleAttribute(PAGE_SHOWN, shown);
			// Pi keeps the list open behind another app (Coding is only hidden): that app's pane stays where it is.
			const open = here() && list?.matches(OPEN) === true;
			if (root.hasAttribute(PAGE_OPEN) !== open) root.toggleAttribute(PAGE_OPEN, open);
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
			list.setAttribute("data-base-ui-swipe-ignore", "all");
			width = list.offsetWidth || width;
			mark();
		};
		const moved = new MutationObserver(mark);
		const watch = () => {
			const found = document.querySelector<HTMLElement>(LIST);
			if (found === list) return;
			moved.disconnect();
			list = found;
			if (found !== null)
				moved.observe(found, { attributes: true, attributeFilter: ["hidden", "data-open", "data-ending-style"] });
			// Another app shown hides Coding, and the list with it, by a style on the list's layer.
			if (found?.parentElement) moved.observe(found.parentElement, { attributes: true, attributeFilter: ["style"] });
			place();
			mark();
		};
		const changed = new MutationObserver(watch);
		changed.observe(document.body, { subtree: true, childList: true });
		watch();
		addEventListener("resize", place);

		/** The pane where the swipe has it, written once a frame. */
		const paint = () => {
			frame = 0;
			const shown = pane();
			if (swipe === undefined || shown === null) return;
			shown.style.transition = "none";
			shown.style.transform = `translateX(${(swipe.opens ? 0 : width) + swipe.at}px)`;
		};
		const began = (event: TouchEvent) => {
			const touch = event.touches[0];
			const target = event.target;
			swipe = undefined;
			probe = [];
			probeOpen = document.querySelector(OPEN) !== null;
			note(
				`start x${Math.round(touch?.clientX ?? -1)} n${event.touches.length} phone${phone()} here${here()} list${list !== null} w${width} open${probeOpen} t:${target instanceof Element ? `${target.tagName}.${String(target.className).slice(0, 40)}` : "?"}`,
			);
			if (event.touches.length > 1 || touch === undefined || !phone() || !here() || !(target instanceof Element))
				return;
			const open = document.querySelector(OPEN) !== null;
			if (!open) {
				// As Pi's: from the chat, not from the screen's edge (the system's Back), nor what drags by itself.
				const root = pane();
				if (root === null || !root.contains(target) || touch.clientX < EDGE)
					return note(`out pane${root !== null} in${root?.contains(target)}`);
				if (target.closest(OWN_DRAG) !== null || ownsDrags(target))
					return note(`own ${target.closest(OWN_DRAG) !== null} ${ownsDrags(target)}`);
			} else if (target.closest(OWN_DRAG) !== null) return note("own-open");
			const samples = [{ x: 0, t: event.timeStamp }];
			swipe = {
				id: touch.identifier,
				x: touch.clientX,
				y: touch.clientY,
				opens: !open,
				taken: false,
				at: 0,
				samples,
			};
		};
		const dragged = (event: TouchEvent) => {
			const touch = [...event.changedTouches].find(({ identifier }) => identifier === swipe?.id);
			if (probe.length > 0 && probe.length < 40)
				note(
					`move ${swipe ? `x${Math.round((touch?.clientX ?? 0) - swipe.x)} taken${swipe.taken}` : "none"} c${event.cancelable} dp${event.defaultPrevented} open${document.querySelector(OPEN) !== null} pane:${pane()?.style.transform ?? "?"}|${pane() ? getComputedStyle(pane() as HTMLElement).transform.slice(0, 30) : ""}`,
				);
			if (swipe === undefined || touch === undefined) return;
			if (!swipe.taken) {
				const dx = touch.clientX - swipe.x;
				const dy = touch.clientY - swipe.y;
				if (Math.hypot(dx, dy) < DECIDE) return;
				const wrongWay = swipe.opens ? dx <= 0 : dx >= 0;
				const steep = Math.abs(dy) > Math.abs(dx) * Math.tan((ANGLE * Math.PI) / 180);
				const scrolls =
					swipe.opens && event.target instanceof Element && scrollerTakes(event.target, pane() ?? document.body);
				// A first move Safari won't let be cancelled still counts, as in Pi's swipe: sideways the page doesn't scroll.
				if (wrongWay || steep || scrolls || document.getSelection()?.isCollapsed === false) {
					note(
						`drop wrong${wrongWay} steep${steep} scrolls${scrolls} sel${document.getSelection()?.isCollapsed === false}`,
					);
					swipe = undefined;
					return;
				}
				swipe.taken = true;
				swipe.x = touch.clientX;
				clearTimeout(settling);
				settling = undefined;
				if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
				mark();
			}
			// Pi's swipe opening the drawer hears the move too; only the page's scroll is kept from it.
			if (event.cancelable) event.preventDefault();
			if (!swipe.opens) event.stopPropagation();
			const along = touch.clientX - swipe.x;
			swipe.at = swipe.opens ? Math.min(width, Math.max(0, along)) : Math.min(0, Math.max(-width, along));
			swipe.samples.push({ x: along, t: event.timeStamp });
			while (swipe.samples.length > 2 && event.timeStamp - (swipe.samples[0]?.t ?? 0) > 100) swipe.samples.shift();
			if (frame === 0) frame = requestAnimationFrame(paint);
		};
		const ended = (event: TouchEvent) => {
			if (probe.length > 0) {
				note(`${event.type} swipe${swipe !== undefined} taken${swipe?.taken} at${swipe?.at}`);
				sendProbe();
			}
			const current = swipe;
			if (current === undefined || ![...event.changedTouches].some(({ identifier }) => identifier === current.id))
				return;
			swipe = undefined;
			cancelAnimationFrame(frame);
			frame = 0;
			const shown = pane();
			if (!current.taken || shown === null) return mark();
			// The speed over the last 100 ms before the release, as Pi's swipe has it: a thumb that rested has none.
			const recent = current.samples.filter(({ t }) => event.timeStamp - t <= 100);
			const first = recent[0];
			const last = recent.at(-1);
			const cancelled = event.type === "touchcancel";
			const speed =
				cancelled || first === undefined || last === undefined || last.t <= first.t
					? 0
					: (last.x - first.x) / (last.t - first.t);
			const toward = current.opens ? speed : -speed;
			// Pi's rule, which decides its drawer: flung, or dragged past half way after its first `SHOW` px.
			const dragged = Math.max(0, Math.abs(current.at) - (current.opens ? SHOW : 0));
			const goesOn = !cancelled && (Math.abs(speed) > FLING ? toward > 0 : dragged / width > 0.5);
			const open = current.opens === goesOn;
			const left = goesOn ? width - Math.abs(current.at) : Math.abs(current.at);
			const slow = FASTEST + ((SLOWEST - FASTEST) * left) / Math.max(width, 1);
			const away = goesOn ? toward : -toward;
			const duration = Math.round(away > 0 ? Math.min(slow, Math.max(FASTEST, (4 * left) / away)) : slow);
			shown.style.transition = `transform ${duration}ms ${SETTLE}`;
			shown.style.transform = `translateX(${open ? width : 0}px)`;
			settling = setTimeout(() => {
				settling = undefined;
				// Pi's swipe decides the same way; if it took no part (a touch it leaves), the drawer follows here.
				const isOpen = document.querySelector(OPEN) !== null;
				if (open && !isOpen) document.querySelector<HTMLElement>("[data-coding-rail-open]")?.click();
				clear(pane());
				mark();
			}, duration);
			mark();
			if (!open && document.querySelector(OPEN) !== null)
				document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		};
		const passive = { capture: true, passive: true };
		const blocking = { capture: true, passive: false };
		addEventListener("touchstart", began, passive);
		addEventListener("touchmove", dragged, blocking);
		addEventListener("touchend", ended, passive);
		addEventListener("touchcancel", ended, passive);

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
			removeEventListener("touchstart", began, passive);
			removeEventListener("touchmove", dragged, blocking);
			removeEventListener("touchend", ended, passive);
			removeEventListener("touchcancel", ended, passive);
			changed.disconnect();
			moved.disconnect();
			removeEventListener("resize", place);
			cancelAnimationFrame(frame);
			clearTimeout(settling);
			for (const name of [UNDER, SHOWN, "data-base-ui-swipe-ignore"]) list?.removeAttribute(name);
			for (const name of [PAGE_SHOWN, PAGE_OPEN]) document.documentElement.removeAttribute(name);
			for (const name of ["top", "height", "left"]) list?.style.removeProperty(name);
			clear(pane());
		};
	}, []);
	return null;
}
