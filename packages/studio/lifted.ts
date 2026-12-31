// The card under the app in use, in the bar.
import { type RefObject, useLayoutEffect, useRef } from "react";

/** As long as `--studio-glide`, which the names of the tabs open and close by (`bar.module.css`). */
const GLIDE = 380;

/**
 * Keeps `card` under the app in use. As it changes the card goes from where it stood to the tab, every frame, while that
 * tab's name opens: so it never trails the tab, and no name stands outside it.
 */
export function useLifted(list: RefObject<HTMLElement | null>, card: RefObject<HTMLElement | null>, key: string): void {
	const was = useRef<{ x: number; width: number } | undefined>(undefined);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` is what moves it.
	useLayoutEffect(() => {
		const root = list.current;
		const lifted = card.current;
		if (root === null || lifted === null) return;
		const set = (x: number, width: number) => {
			lifted.style.transform = `translateX(${x}px)`;
			lifted.style.inlineSize = `${width}px`;
			was.current = { x, width };
		};
		const cell = () => root.querySelector<HTMLElement>("[aria-current]");
		const from = lifted.hasAttribute("data-on") ? was.current : undefined;
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		let frame = 0;
		let begun = 0;
		const place = () => {
			const now = cell();
			lifted.toggleAttribute("data-on", now !== null);
			if (now === null) return;
			const t = from === undefined || still ? 1 : Math.min(1, (performance.now() - begun) / GLIDE);
			const e = ease(t);
			const to = { x: now.offsetLeft, width: now.offsetWidth };
			if (from === undefined || t === 1) set(to.x, to.width);
			else set(from.x + (to.x - from.x) * e, from.width + (to.width - from.width) * e);
			if (t < 1) frame = requestAnimationFrame(place);
		};
		begun = performance.now();
		place();
		const resized = new ResizeObserver(() => {
			if (frame === 0 || performance.now() - begun >= GLIDE) place();
		});
		for (const each of root.children) if (each !== lifted) resized.observe(each);
		return () => {
			cancelAnimationFrame(frame);
			resized.disconnect();
		};
	}, [list, card, key]);
}

/** `--studio-glide`'s curve, cubic-bezier(0.22, 1, 0.36, 1), at `t`. */
function ease(t: number): number {
	if (t <= 0 || t >= 1) return t <= 0 ? 0 : 1;
	const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 24; i++) {
		const mid = (lo + hi) / 2;
		if (at(0.22, 0.36, mid) < t) lo = mid;
		else hi = mid;
	}
	return at(1, 1, (lo + hi) / 2);
}
