// The card under the app in use, in the bar, and the tabs gliding to where they stand now.
import { type RefObject, useLayoutEffect, useRef } from "react";

/** `--studio-glide`. */
const GLIDE = { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };

/**
 * Keeps `card` under the app in use. As it changes, the tabs take their new widths at once, and then every tab, the
 * card and the name that opened glide from where they stood by transform and opacity alone. The page that opens keeps the
 * browser busy for a while, and those go on beside it, where anything that changed a width stood still.
 */
export function useLifted(list: RefObject<HTMLElement | null>, card: RefObject<HTMLElement | null>, key: string): void {
	const stood = useRef(new Map<Element, Spot>());
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` is what moves it.
	useLayoutEffect(() => {
		const root = list.current;
		const lifted = card.current;
		if (root === null || lifted === null) return;
		const cells = () => [...root.children].filter((each) => each !== lifted);
		const place = () => {
			const now = root.querySelector<HTMLElement>("[aria-current]");
			lifted.toggleAttribute("data-on", now !== null);
			if (now !== null) {
				lifted.style.transform = `translateX(${now.offsetLeft}px)`;
				lifted.style.inlineSize = `${now.offsetWidth}px`;
			}
		};
		// Where each stands without a glide, for the next change to start from.
		const remember = () => {
			const left = root.getBoundingClientRect().left;
			for (const each of cells())
				if (each instanceof HTMLElement)
					stood.current.set(each, { left: left + each.offsetLeft, width: each.offsetWidth });
			const now = root.querySelector<HTMLElement>("[aria-current]");
			if (now !== null) stood.current.set(lifted, { left: left + now.offsetLeft, width: now.offsetWidth });
		};
		const card0 = lifted.hasAttribute("data-on") ? stood.current.get(lifted) : undefined;
		place();
		if (!matchMedia("(prefers-reduced-motion: reduce)").matches) glide(root, lifted, cells(), stood.current, card0);
		remember();
		const resized = new ResizeObserver(() => {
			place();
			remember();
		});
		for (const each of cells()) resized.observe(each);
		return () => resized.disconnect();
	}, [list, card, key]);
}

/** Where one stands in the window, as laid out: without the glide it may be in. */
type Spot = { readonly left: number; readonly width: number };

function glide(
	root: HTMLElement,
	lifted: HTMLElement,
	cells: Element[],
	stood: Map<Element, Spot>,
	card0: Spot | undefined,
): void {
	const left = root.getBoundingClientRect().left;
	for (const each of [lifted, ...cells]) for (const one of each.getAnimations()) one.cancel();
	for (const each of cells) {
		const was = stood.get(each);
		if (was === undefined) continue;
		if (!(each instanceof HTMLElement)) continue;
		const is = { left: left + each.offsetLeft, width: each.offsetWidth };
		const dx = was.left - is.left;
		if (Math.abs(dx) > 0.5) each.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], GLIDE);
		// A name that opened comes in as the tab grows.
		if (is.width > was.width + 0.5) {
			const name = each.querySelector(":scope > span");
			name?.animate([{ opacity: 0 }, { opacity: 1 }], GLIDE);
		}
	}
	if (card0 === undefined) return;
	const width = lifted.offsetWidth;
	if (width === 0) return;
	const x = card0.left - left;
	lifted.animate(
		[{ transform: `translateX(${x}px) scaleX(${card0.width / width})` }, { transform: lifted.style.transform }],
		GLIDE,
	);
}
