// On a phone the list of sessions lies under the page, and the page slides off it to the right, a card with the
// screen's own round corners, as the desktop's sidebar stands beside its panes. Pi draws the list as a drawer over the
// page; whatever moves it (☰, a swipe from the chat, Pi's own swipe back, Back) moves its popup, so the page follows
// where the popup is in each frame, and the popup itself only moves a quarter of that, under it.
import { useEffect } from "react";
import "./slide.module.css";

const LIST = "[data-coding-drawer-kept]";
const PAGE = "[data-frame]";
const SLID = "data-studio-slid";
/** How much of its way the list moves itself while the page slides off it. */
const DRIFT = 0.25;
const phone = () => matchMedia("(width < 48rem)").matches;

export function SlideOver() {
	useEffect(() => {
		let frame = 0;
		let still = 0;
		let last = Number.NaN;
		let page: HTMLElement | null = null;
		const rest = () => {
			page?.removeAttribute(SLID);
			page?.style.removeProperty("transform");
			page?.style.removeProperty("--studio-slid");
			document.querySelector<HTMLElement>(LIST)?.style.removeProperty("translate");
			page = null;
			last = Number.NaN;
		};
		const follow = () => {
			frame = 0;
			const list = document.querySelector<HTMLElement>(LIST);
			const width = list?.offsetWidth ?? 0;
			if (list === null || width === 0 || !phone()) return rest();
			page = document.querySelector<HTMLElement>(PAGE);
			if (page === null) return;
			// Where the popup is now, in the middle of its own transition too.
			const at = new DOMMatrix(getComputedStyle(list).transform).m41;
			const open = Math.min(1, Math.max(0, 1 + at / width));
			list.style.translate = `${-at * (1 - DRIFT)}px`;
			page.style.transform = `translateX(${open * width}px)`;
			page.style.setProperty("--studio-slid", String(open));
			page.toggleAttribute(SLID, open > 0);
			still = open === last ? still + 1 : 0;
			last = open;
			// Followed until it has stood still for a few frames; a change of the popup starts it again.
			if (still < 4) frame = requestAnimationFrame(follow);
		};
		const wake = () => {
			still = 0;
			if (frame === 0) frame = requestAnimationFrame(follow);
		};
		// The popup's own changes start it; the page's are only looked through for a new popup.
		let watched: Element | null = null;
		const moved = new MutationObserver(wake);
		const watch = () => {
			const list = document.querySelector(LIST);
			if (list === watched) return;
			moved.disconnect();
			watched = list;
			if (list !== null)
				moved.observe(list, {
					attributes: true,
					attributeFilter: [
						"style",
						"hidden",
						"data-open",
						"data-starting-style",
						"data-ending-style",
						"data-swiping",
					],
				});
			wake();
		};
		const changed = new MutationObserver(watch);
		changed.observe(document.body, { subtree: true, childList: true });
		watch();
		addEventListener("resize", wake);
		return () => {
			changed.disconnect();
			moved.disconnect();
			removeEventListener("resize", wake);
			cancelAnimationFrame(frame);
			rest();
		};
	}, []);
	return null;
}
