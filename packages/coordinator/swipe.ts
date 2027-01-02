// One swipe across the app, on a phone: left and right go through a page's tabs, the page following the thumb, as a
// phone's own tabs do. Before the first tab lies what the page came from (Coding's list of sessions, a Coordinator's
// list): a swipe right there is that one's. Every swipe feels the same, by Pi's own rule (coding/drag-gesture.ts): it
// is decided after `DECIDE` px within `ANGLE`°, never from the screen's very edges (the system's Back), over what drags
// or scrolls that way by itself, or while text is selected; let go past half way or flung, it goes on, else it goes
// back, in the same time and curve.
// Smooth: a move writes one transform, once a frame, and nothing is rendered until the page has gone.
// The same file in packages/studio, packages/coordinator.

import { useEffect, useRef } from "react";

/** px before a move is a swipe or not, and the steepest a swipe goes, in degrees. */
export const DECIDE = 6;
export const ANGLE = 35;
/** px at each side left to the system. */
export const EDGE = 48;
/** The share of the width past which a swipe goes on, and the speed, in px/ms, at which a fling does. */
export const GOES = 0.5;
export const FLING = 0.3;
export const SETTLE = "cubic-bezier(0.2, 0.8, 0.4, 1)";
const SLOWEST = 320;
const FASTEST = 120;
/** How much less a page moves past the last tab. */
const GIVES = 0.25;
/** On the page's root while a swipe settles: a new one waits for it. */
const SETTLING = "data-swipe-settling";
export const OWN_DRAG = "input, textarea, select, [contenteditable=''], [contenteditable='true']";

/** How long a settle takes, `left` px still to go of `total`, at `toward` px/ms its way, as Pi's. */
export function settleTime(left: number, total: number, toward: number): number {
	const slow = FASTEST + (SLOWEST - FASTEST) * Math.min(1, left / Math.max(total, 1));
	return Math.round(toward > 0 ? Math.min(slow, Math.max(FASTEST, (4 * left) / toward)) : slow);
}

/** Whether a move `dx`, `dy` from where it began is still too short, or too steep, to be a swipe. */
export const undecided = (dx: number, dy: number) => Math.hypot(dx, dy) < DECIDE;
export const steep = (dx: number, dy: number) => Math.abs(dy) > Math.abs(dx) * Math.tan((ANGLE * Math.PI) / 180);

/** Whether `target` or an element above it, up to `root`, drags by itself, or scrolls the way the finger `goes`. */
export function takesItself(target: Element, root: Element, goes: 1 | -1): boolean {
	if (target.closest(OWN_DRAG) !== null) return true;
	for (let element: Element | null = target; element !== null && element !== root; element = element.parentElement) {
		const style = getComputedStyle(element);
		if (style.touchAction === "none") return true;
		if (style.overflowX !== "auto" && style.overflowX !== "scroll") continue;
		const left = element.scrollWidth - element.clientWidth - Math.abs(element.scrollLeft);
		if (goes === 1 ? left > 0.5 : Math.abs(element.scrollLeft) > 0.5) return true;
	}
	return false;
}

// A tab's swipe hears a move before anyone else does, so a swipe it takes is no other's (Pi's own opening the list):
// heard on the window from when this file loads, before Pi's app listens.
const first = new Set<(event: TouchEvent) => void>();
if (typeof window !== "undefined")
	window.addEventListener(
		"touchmove",
		(event) => {
			for (const heard of first) heard(event);
		},
		{ capture: true, passive: false },
	);

export type TabSwipe = {
	/** Whether a swipe may begin: tabs are shown. */
	readonly on: boolean;
	/** Where a swipe begins: the page shown, under the tabs. */
	readonly page: () => HTMLElement | null;
	/** Whether there is a tab `by` away. */
	readonly has: (by: 1 | -1) => boolean;
	/** Shows the tab `by` away. */
	readonly go: (by: 1 | -1) => void;
	/** Whether a swipe toward `by` is another's: one right on the first tab, where what lies before has its own. */
	readonly leaves?: (by: 1 | -1) => boolean;
	/** The tabs in order, the one shown marked `data-active`: its ground glides to the next with the page. */
	readonly tabs?: () => readonly HTMLElement[];
};

/** Where a tab is in its row, in the row's own coordinates (it scrolls). */
type Box = { x: number; y: number; w: number; h: number };
const boxOf = (tab: HTMLElement, row: HTMLElement): Box => {
	const at = tab.getBoundingClientRect();
	const of = row.getBoundingClientRect();
	return {
		x: at.left - of.left - row.clientLeft + row.scrollLeft,
		y: at.top - of.top - row.clientTop + row.scrollTop,
		w: at.width,
		h: at.height,
	};
};

/**
 * The ground of the tab shown, lifted off it for a swipe: it lies under the tabs' words in their row and glides toward
 * the tab the page goes to, as far as the page has gone.
 */
function liftGround(tabs: readonly HTMLElement[]) {
	const at = tabs.findIndex((tab) => tab.hasAttribute("data-active"));
	const shown = tabs[at];
	const row = shown?.parentElement;
	if (shown === undefined || row == null) return undefined;
	const look = getComputedStyle(shown);
	// A tab shown by a line, not a ground (Pi's own look), keeps it.
	if (look.backgroundColor === "transparent" || look.backgroundColor === "rgba(0, 0, 0, 0)") return undefined;
	const from = boxOf(shown, row);
	const ground = document.createElement("span");
	ground.setAttribute("aria-hidden", "true");
	Object.assign(ground.style, {
		position: "absolute",
		left: "0",
		top: `${from.y}px`,
		height: `${from.h}px`,
		width: `${from.w}px`,
		transform: `translateX(${from.x}px)`,
		background: look.backgroundColor,
		borderRadius: look.borderRadius,
		zIndex: "-1",
		pointerEvents: "none",
	});
	const before = { position: row.style.position, isolation: row.style.isolation };
	if (getComputedStyle(row).position === "static") row.style.position = "relative";
	row.style.isolation = "isolate";
	row.prepend(ground);
	shown.style.setProperty("background", "transparent");
	const boxes = new Map<number, Box | undefined>();
	const toward = (by: 1 | -1) => {
		if (!boxes.has(by)) {
			const next = tabs[at + by];
			boxes.set(by, next === undefined ? undefined : boxOf(next, row));
			next?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
		}
		return boxes.get(by);
	};
	/** Puts it `share` of the way toward the tab `by` away, in `ms` (none: at once). */
	const put = (by: 1 | -1, share: number, ms = 0) => {
		const to = toward(by) ?? from;
		const x = from.x + (to.x - from.x) * share;
		const w = from.w + (to.w - from.w) * share;
		ground.style.transition = ms === 0 ? "none" : `transform ${ms}ms ${SETTLE}, width ${ms}ms ${SETTLE}`;
		ground.style.transform = `translateX(${x}px)`;
		ground.style.width = `${w}px`;
	};
	/** Gives the tabs their own grounds back. */
	const drop = () => {
		ground.remove();
		shown.style.removeProperty("background");
		row.style.position = before.position;
		row.style.isolation = before.isolation;
	};
	return { put, drop };
}

/** Lets the page `swipe` shows be swiped to the tab beside. */
export function useTabSwipe(swipe: TabSwipe): void {
	const now = useRef(swipe);
	now.current = swipe;
	useEffect(() => {
		let touch: { id: number; x: number; y: number; taken: boolean; at: number; samples: { x: number; t: number }[] };
		let live = false;
		let frame = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;
		/** The page the swipe moves. */
		let root: HTMLElement | null = null;
		// A touch stays on its first target even when a render takes it out (the chat replacing its rows), and its
		// moves and release then no longer reach the window: they are heard on the target too, as Pi's own drags do.
		let target: Element | undefined;
		const passive = { passive: true } as const;
		const detached = (event: Event) => {
			if (target?.isConnected !== false || !(event instanceof TouchEvent)) return;
			if (event.type === "touchmove") moved(event);
			else ended(event);
		};
		const forget = () => {
			target?.removeEventListener("touchmove", detached);
			target?.removeEventListener("touchend", detached);
			target?.removeEventListener("touchcancel", detached);
			target = undefined;
		};
		const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
		/** The shown tab's ground, lifted while a swipe is under way. */
		let ground: ReturnType<typeof liftGround>;
		const dropGround = () => {
			ground?.drop();
			ground = undefined;
		};
		/** The share of the way to the tab `by` away the page has gone. */
		const share = (by: 1 | -1) =>
			now.current.leaves?.(by) === true || !now.current.has(by)
				? 0
				: Math.min(1, Math.abs(touch.at) / Math.max(1, root?.clientWidth ?? innerWidth));
		const paint = () => {
			frame = 0;
			if (root === null) return;
			const by: 1 | -1 = touch.at < 0 ? 1 : -1;
			ground?.put(by, share(by));
			root.style.transition = "none";
			root.style.transform = `translateX(${touch.at}px)`;
		};
		const clear = (page: HTMLElement | null) => {
			page?.style.removeProperty("transform");
			page?.style.removeProperty("transition");
		};
		/** Moves `page` to `x` in `ms`, then does `then`. */
		const slide = (page: HTMLElement | null, x: number, ms: number, then: () => void) => {
			if (page !== null) {
				page.style.transition = `transform ${ms}ms ${SETTLE}`;
				page.style.transform = `translateX(${x}px)`;
			}
			clearTimeout(timer);
			timer = setTimeout(then, ms);
		};
		/** Whether a swipe settles, from its release until the page it shows is in place: a new one waits. */
		let settling = false;
		const settled = (page: HTMLElement | null) => {
			clear(page);
			dropGround();
			settling = false;
			document.documentElement.removeAttribute(SETTLING);
		};
		const began = (event: TouchEvent) => {
			const start = event.touches[0];
			live = false;
			forget();
			if (!now.current.on || event.touches.length > 1 || start === undefined || settling) return;
			root = now.current.page();
			if (root === null || !(event.target instanceof Node) || !root.contains(event.target)) return;
			if (start.clientX < EDGE || start.clientX > innerWidth - EDGE) return;
			touch = {
				id: start.identifier,
				x: start.clientX,
				y: start.clientY,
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
			if (found === undefined || root === null) return;
			const dx = found.clientX - touch.x;
			if (!touch.taken) {
				const dy = found.clientY - touch.y;
				if (undecided(dx, dy)) return;
				const by: 1 | -1 = dx < 0 ? 1 : -1;
				const on = event.target instanceof Element ? event.target : root;
				if (
					steep(dx, dy) ||
					now.current.leaves?.(by) === true ||
					takesItself(on, root, by) ||
					document.getSelection()?.isCollapsed === false
				) {
					live = false;
					return;
				}
				touch.taken = true;
				dropGround();
				ground = liftGround(now.current.tabs?.() ?? []);
				touch.x = found.clientX;
				if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
			}
			if (event.cancelable) event.preventDefault();
			event.stopImmediatePropagation();
			const along = found.clientX - touch.x;
			const by: 1 | -1 = along < 0 ? 1 : -1;
			touch.at = now.current.leaves?.(by) === true ? 0 : now.current.has(by) ? along : along * GIVES;
			touch.samples.push({ x: along, t: event.timeStamp });
			while (touch.samples.length > 2 && event.timeStamp - (touch.samples[0]?.t ?? 0) > 100) touch.samples.shift();
			if (frame === 0) frame = requestAnimationFrame(paint);
		};
		const ended = (event: TouchEvent) => {
			forget();
			if (!live) return;
			live = false;
			if (!touch.taken) return;
			cancelAnimationFrame(frame);
			frame = 0;
			const page = root;
			const width = page?.clientWidth ?? innerWidth;
			const recent = touch.samples.filter(({ t }) => event.timeStamp - t <= 100);
			const first = recent[0];
			const last = recent.at(-1);
			const cancelled = event.type === "touchcancel";
			const speed = !cancelled && first && last && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
			const by: 1 | -1 = touch.at < 0 ? 1 : -1;
			const toward = -by * speed;
			const goes =
				!cancelled &&
				now.current.has(by) &&
				(Math.abs(speed) > FLING ? toward > 0 : Math.abs(touch.at) / width > GOES);
			const left = goes ? width - Math.abs(touch.at) : Math.abs(touch.at);
			const ms = settleTime(left, width, goes ? toward : -toward);
			settling = true;
			document.documentElement.setAttribute(SETTLING, "");
			ground?.put(by, goes ? 1 : 0, ms);
			if (!goes) return slide(page, 0, ms, () => settled(page));
			if (still()) {
				settled(page);
				return now.current.go(by);
			}
			slide(page, -by * width, ms, () => {
				now.current.go(by);
				// The next page comes in from the side the finger left, once it is drawn.
				requestAnimationFrame(() => {
					const next = now.current.page();
					if (next !== page) clear(page);
					// The tab shown is the next one now, with its own ground.
					dropGround();
					if (next === null) return settled(null);
					next.style.transition = "none";
					next.style.transform = `translateX(${by * width * 0.3}px)`;
					requestAnimationFrame(() => slide(next, 0, FASTEST * 1.5, () => settled(next)));
				});
			});
		};
		// On the window: a touch's events go to the element it began on, which a render may have taken out meanwhile.
		addEventListener("touchstart", began, passive);
		first.add(moved);
		addEventListener("touchend", ended, passive);
		addEventListener("touchcancel", ended, passive);
		return () => {
			removeEventListener("touchstart", began);
			first.delete(moved);
			removeEventListener("touchend", ended);
			removeEventListener("touchcancel", ended);
			forget();
			cancelAnimationFrame(frame);
			clearTimeout(timer);
			settled(root);
		};
	}, []);
}
