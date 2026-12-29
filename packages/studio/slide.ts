// On a phone the list of sessions lies still under the page's pane, between Pi's bar and the bottom bar, and the pane
// slides off it to the right, as a desktop's sidebar opens beside its panes. Pi draws the list as a drawer over the
// page; here it is held still (`slide.module.css`) and the pane moves instead: by its own transition when the drawer
// opens or closes (☰, a tap, Back), and with the finger during a swipe, whose place Pi and Elanor write on the drawer.
// Copied as they are written, the pane's move starts in the same frame as theirs.
import { useEffect } from "react";
import "./slide.module.css";

const LIST = "[data-coding-drawer-kept]";
const PANE = "[data-frame] > main";
const UNDER = "data-studio-under";
const TAPS = ["pointerdown", "mousedown", "click"] as const;
const phone = () => matchMedia("(width < 48rem)").matches;

/** Where a swipe has the drawer, in px from open (negative toward closed), or undefined if no swipe moves it. */
function swiped(list: HTMLElement): number | undefined {
	// Pi's swipe from the chat: an inline transform, in px while dragged, in % as it is put back.
	const pi = /translateX\((-?[\d.]+)(px|%)\)/.exec(list.style.transform);
	if (pi !== null) return pi[2] === "%" ? (Number(pi[1]) / 100) * list.offsetWidth : Number(pi[1]);
	// Elanor's swipe on the drawer itself, toward closed.
	if (!list.hasAttribute("data-swiping")) return undefined;
	return Math.min(0, Number.parseFloat(list.style.getPropertyValue("--drawer-swipe-movement-x")) || 0);
}

export function SlideOver() {
	useEffect(() => {
		let list: HTMLElement | null = null;
		const clear = (pane: HTMLElement | null) => {
			pane?.style.removeProperty("transform");
			pane?.style.removeProperty("transition");
		};
		const follow = () => {
			const pane = document.querySelector<HTMLElement>(PANE);
			if (list === null || pane === null || !phone()) {
				list?.removeAttribute(UNDER);
				return clear(pane);
			}
			// Laid between the bars, also while it is closed, so it never shows a frame over them as it opens.
			const { top, height } = pane.getBoundingClientRect();
			const from = list.parentElement?.getBoundingClientRect().top ?? 0;
			const place = { top: `${top - from}px`, height: `${height}px`, left: `${pane.offsetLeft}px` };
			for (const [name, value] of Object.entries(place))
				if (list.style.getPropertyValue(name) !== value) list.style.setProperty(name, value);
			list.setAttribute(UNDER, "");
			const at = swiped(list);
			if (at === undefined) return clear(pane);
			pane.style.transition = list.style.transition.replace(/,?\s*opacity[^,]*/, "") || "none";
			pane.style.transform = `translateX(${Math.max(0, list.offsetWidth + at)}px)`;
		};
		const moved = new MutationObserver(follow);
		const watch = () => {
			const found = document.querySelector<HTMLElement>(LIST);
			if (found === list) return;
			moved.disconnect();
			list = found;
			if (found !== null)
				moved.observe(found, { attributes: true, attributeFilter: ["style", "hidden", "data-swiping"] });
			follow();
		};
		const changed = new MutationObserver(watch);
		changed.observe(document.body, { subtree: true, childList: true });
		watch();
		addEventListener("resize", follow);
		// The pane lies over Pi's dimming, which closed the list on a tap: a tap on the pane closes it, and does
		// nothing else.
		const tapped = (event: Event) => {
			if (!phone() || document.querySelector("[data-coding-drawer][data-open]") === null) return;
			if (!(event.target instanceof Element) || event.target.closest(PANE) === null) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.type === "click")
				document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		};
		for (const type of TAPS) addEventListener(type, tapped, { capture: true });
		return () => {
			for (const type of TAPS) removeEventListener(type, tapped, { capture: true });
			changed.disconnect();
			moved.disconnect();
			removeEventListener("resize", follow);
			list?.removeAttribute(UNDER);
			for (const name of ["top", "height", "left"]) list?.style.removeProperty(name);
			clear(document.querySelector<HTMLElement>(PANE));
		};
	}, []);
	return null;
}
