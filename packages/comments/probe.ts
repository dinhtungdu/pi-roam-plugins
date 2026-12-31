// The eyes of the layer inside a page: which words are marked, which part is pressed, and where the places commented on are now. It
// changes nothing in the page. For a widget its source runs in the widget's own frame, so it uses nothing from outside itself; for
// a document the same function runs on this page.
import type { Anchor } from "./contract.ts";

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };

/** To the probe: whether comments are on, and the places to follow; or show one, high up where a sheet covers the rest. */
export type Told =
	| {
			readonly kind: "set";
			readonly on: boolean;
			readonly places: readonly { readonly id: string; readonly anchor: Anchor }[];
	  }
	| { readonly kind: "go"; readonly id: string; readonly high: boolean };

/** From it: where each place is (`null`: not in this version), what the pointer is over, what was picked, a press on nothing. */
export type Seen =
	| { readonly kind: "places"; readonly places: Readonly<Record<string, readonly Box[] | null>> }
	| { readonly kind: "over"; readonly box: Box | null }
	| {
			readonly kind: "marked";
			readonly anchor: Anchor | null;
			readonly boxes: readonly Box[];
			readonly touch: boolean;
	  }
	| { readonly kind: "pressed"; readonly anchor: Anchor; readonly boxes: readonly Box[] }
	| { readonly kind: "nothing" };

export type Probe = { readonly tell: (told: Told) => void; readonly stop: () => void };

export function probe(root: HTMLElement, say: (seen: Seen) => void): Probe {
	const page = root.ownerDocument;
	const view = page.defaultView as Window & typeof globalThis;
	const PARTS =
		"button,svg,img,canvas,video,picture,input,select,textarea,summary,label,figcaption,li,p,h1,h2,h3,h4,h5,h6,blockquote,pre,td,th,dt,dd,a";
	const cut = (text: string, most: number) => text.replace(/\s+/g, " ").trim().slice(0, most);
	const bare = (text: string) => text.replace(/\s+/g, "");
	let on = false;
	let places: readonly { readonly id: string; readonly anchor: Anchor }[] = [];
	let queued = false;
	let last = "";
	/** The words of the page without white space, and whose each letter is: read again once the page changed. */
	let text: { readonly bare: string; readonly nodes: Text[]; readonly starts: number[] } | undefined;
	let found = new Map<string, Range | Element | null>();

	const read = () => {
		if (text !== undefined) return text;
		const nodes: Text[] = [];
		const starts: number[] = [];
		let all = "";
		const walker = page.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
			if ((node.parentElement?.closest("script,style,noscript,template") ?? null) !== null) continue;
			const own = bare(node.nodeValue ?? "");
			if (own === "") continue;
			nodes.push(node as Text);
			starts.push(all.length);
			all += own;
		}
		text = { bare: all, nodes, starts };
		return text;
	};
	/** The place in the page of letter `at`, counted without white space; `end`: right after it. */
	const pointOf = (at: number, end: boolean): readonly [Text, number] | undefined => {
		const { nodes, starts } = read();
		let low = 0;
		let high = starts.length - 1;
		while (low < high) {
			const middle = (low + high + 1) >> 1;
			if ((starts[middle] as number) <= at) low = middle;
			else high = middle - 1;
		}
		const node = nodes[low];
		if (node === undefined) return undefined;
		let left = at - (starts[low] as number);
		const value = node.nodeValue ?? "";
		for (let index = 0; index < value.length; index++) {
			if (/\s/.test(value[index] as string)) continue;
			if (left === 0) return [node, end ? index + 1 : index];
			left--;
		}
		return undefined;
	};
	/** Which letter, counted without white space, `node` at `offset` stands before. */
	const letterAt = (node: Node, offset: number): number => {
		const { nodes, starts, bare: all } = read();
		const range = page.createRange();
		range.selectNodeContents(root);
		range.setEnd(node, offset);
		for (let index = nodes.length - 1; index >= 0; index--) {
			const one = nodes[index] as Text;
			if (one === node) return (starts[index] as number) + bare((one.nodeValue ?? "").slice(0, offset)).length;
			if (range.comparePoint(one, 0) < 0 || (range.comparePoint(one, 0) === 0 && one !== node))
				return (starts[index] as number) + bare(one.nodeValue ?? "").length;
		}
		return offset === 0 ? 0 : all.length;
	};
	const agreeing = (a: string, b: string, fromEnd: boolean) => {
		let same = 0;
		while (
			same < a.length &&
			same < b.length &&
			(fromEnd ? a[a.length - 1 - same] === b[b.length - 1 - same] : a[same] === b[same])
		)
			same++;
		return same;
	};
	const sectionOf = (element: Element): string => {
		let heading = "";
		for (const one of root.querySelectorAll("h1,h2,h3,h4")) {
			if (one === element || one.contains(element)) return cut(one.textContent ?? "", 200);
			if ((one.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) === 0) break;
			heading = cut(one.textContent ?? "", 200);
		}
		return heading;
	};
	const pathOf = (element: Element): string => {
		const steps: string[] = [];
		for (let one: Element | null = element; one !== null && one !== root; one = one.parentElement) {
			if (one.id !== "" && page.querySelectorAll(`#${view.CSS.escape(one.id)}`).length === 1) {
				steps.unshift(`#${view.CSS.escape(one.id)}`);
				return steps.join(">").slice(0, 1_000);
			}
			let nth = 1;
			for (let before = one.previousElementSibling; before !== null; before = before.previousElementSibling)
				if (before.localName === one.localName) nth++;
			steps.unshift(`${one.localName}:nth-of-type(${nth})`);
		}
		return `:scope>${steps.join(">")}`.slice(0, 1_000);
	};
	const wordsOf = (element: Element) =>
		cut(element.textContent || element.getAttribute("aria-label") || element.getAttribute("alt") || "", 600);
	const rangeOf = (anchor: Anchor): Range | null => {
		const { bare: all } = read();
		const quote = bare(anchor.quote);
		if (quote === "") return null;
		let best = -1;
		let most = -1;
		for (let at = all.indexOf(quote); at >= 0; at = all.indexOf(quote, at + 1)) {
			const same =
				agreeing(all.slice(Math.max(0, at - 80), at), bare(anchor.before), true) +
				agreeing(all.slice(at + quote.length, at + quote.length + 80), bare(anchor.after), false);
			if (same > most) [best, most] = [at, same];
		}
		if (best < 0) return null;
		const from = pointOf(best, false);
		const to = pointOf(best + quote.length - 1, true);
		if (from === undefined || to === undefined) return null;
		const range = page.createRange();
		range.setStart(...from);
		range.setEnd(...to);
		return range;
	};
	const partOf = (anchor: Anchor): Element | null => {
		let there: Element | null = null;
		try {
			there = root.querySelector(anchor.path);
		} catch {}
		// A picture says nothing of itself: where it stood is all there is.
		if (there !== null && there.localName === anchor.tag && wordsOf(there) === anchor.quote) return there;
		if (anchor.quote !== "")
			for (const one of root.querySelectorAll(anchor.tag)) if (wordsOf(one) === anchor.quote) return one;
		return there !== null && there.localName === anchor.tag && sectionOf(there) === anchor.section ? there : null;
	};
	const boxesOf = (place: Range | Element): Box[] => {
		const rects =
			"getClientRects" in place && place instanceof view.Range
				? [...place.getClientRects()]
				: [place.getBoundingClientRect()];
		const boxes: Box[] = [];
		for (const { x, y, width, height } of rects) {
			if (width < 1 || height < 1) continue;
			// Of one line, however many letters' boxes it comes in.
			const before = boxes.at(-1);
			if (before !== undefined && Math.abs(before.y - y) < 4 && x <= before.x + before.w + 6 && x >= before.x)
				boxes[boxes.length - 1] = {
					x: before.x,
					y: Math.min(before.y, y),
					w: Math.max(before.w, x + width - before.x),
					h: Math.max(before.h, height),
				};
			else boxes.push({ x, y, w: width, h: height });
		}
		return boxes;
	};
	/** Brings it in sight in its own scroller alone: `scrollIntoView` moves the page around a widget's frame too. */
	const reveal = (element: Element, high: boolean) => {
		let scroller = element.parentElement;
		while (scroller !== null && scroller !== page.body && scroller !== page.documentElement) {
			const scrolls = /auto|scroll/.test(view.getComputedStyle(scroller).overflowY);
			if (scrolls && scroller.scrollHeight > scroller.clientHeight + 1) break;
			scroller = scroller.parentElement;
		}
		const inner = scroller !== null && scroller !== page.body && scroller !== page.documentElement;
		const over = inner ? (scroller as Element).getBoundingClientRect() : { top: 0, height: view.innerHeight };
		const at = element.getBoundingClientRect();
		const from = at.top - over.top;
		if (from >= 48 && from + Math.min(at.height, 80) <= over.height * (high ? 0.35 : 0.75)) return;
		const by = from - (high ? 72 : over.height * 0.3);
		if (inner) (scroller as Element).scrollBy({ top: by });
		else view.scrollBy({ top: by });
	};
	const isThere = (place: Range | Element | null | undefined): boolean =>
		place !== null &&
		place !== undefined &&
		(place instanceof view.Range ? place.startContainer.isConnected && !place.collapsed : place.isConnected);
	const look = () => {
		queued = false;
		const now: Record<string, readonly Box[] | null> = {};
		if (on)
			for (const { id, anchor } of places) {
				let place = found.get(id);
				if (!isThere(place)) {
					place = anchor.kind === "words" ? rangeOf(anchor) : partOf(anchor);
					found.set(id, place);
				}
				now[id] = place === null || place === undefined ? null : boxesOf(place);
			}
		const said = JSON.stringify(now);
		if (said === last) return;
		last = said;
		say({ kind: "places", places: now });
	};
	const soon = () => {
		if (queued) return;
		queued = true;
		view.requestAnimationFrame(look);
	};
	const changed = () => {
		text = undefined;
		for (const [id, place] of found) if (!isThere(place)) found.delete(id);
		if (on) soon();
	};
	const markedNow = (): { readonly anchor: Anchor; readonly boxes: readonly Box[] } | undefined => {
		const selection = page.getSelection();
		if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return undefined;
		const range = selection.getRangeAt(0);
		if (!root.contains(range.commonAncestorContainer)) return undefined;
		const quote = cut(selection.toString(), 600);
		if (quote === "") return undefined;
		const { bare: all } = read();
		const from = letterAt(range.startContainer, range.startOffset);
		const to = from + bare(quote).length;
		const element =
			range.startContainer instanceof view.Element ? range.startContainer : range.startContainer.parentElement;
		return {
			anchor: {
				kind: "words",
				quote,
				before: all.slice(Math.max(0, from - 60), from),
				after: all.slice(to, to + 60),
				section: element === null ? "" : sectionOf(element),
				tag: "",
				path: "",
			},
			boxes: boxesOf(range),
		};
	};
	const partAt = (target: EventTarget | null): Element | undefined => {
		if (!(target instanceof view.Element) || !root.contains(target) || target === root || target === page.body)
			return undefined;
		const part = target.closest(PARTS);
		return part !== null && root.contains(part) && part !== root ? (part.closest("svg,button") ?? part) : target;
	};
	const heldBack = (event: Event) => {
		event.preventDefault();
		event.stopImmediatePropagation();
	};
	let touch = false;
	const onDown = (event: PointerEvent) => {
		touch = event.pointerType !== "mouse";
	};
	const onMove = (event: PointerEvent) => {
		if (!on || event.pointerType !== "mouse") return;
		const part = event.buttons === 0 ? partAt(event.target) : undefined;
		say({ kind: "over", box: part === undefined ? null : (boxesOf(part)[0] ?? null) });
	};
	const onLeave = () => {
		if (on) say({ kind: "over", box: null });
	};
	const onClick = (event: MouseEvent) => {
		if (!on || !(event.target instanceof view.Node) || !root.contains(event.target)) return;
		heldBack(event);
		const marked = markedNow();
		if (marked !== undefined) {
			if (!touch) say({ kind: "marked", ...marked, touch: false });
			return;
		}
		const part = partAt(event.target);
		if (part === undefined) return say({ kind: "nothing" });
		const all = wordsOf(part);
		say({
			kind: "pressed",
			anchor: {
				kind: "part",
				quote: all,
				before: "",
				after: "",
				section: sectionOf(part),
				tag: part.localName.slice(0, 60),
				path: pathOf(part),
			},
			boxes: boxesOf(part),
		});
	};
	// With a finger the words are marked by the handles, after which no click comes: the layer offers a button at them.
	let rest: ReturnType<typeof setTimeout> | undefined;
	const onSelect = () => {
		if (!on || !touch) return;
		clearTimeout(rest);
		rest = setTimeout(() => {
			const marked = markedNow();
			say(
				marked === undefined
					? { kind: "marked", anchor: null, boxes: [], touch: true }
					: { kind: "marked", ...marked, touch: true },
			);
		}, 250);
	};
	const observer = new view.MutationObserver(changed);
	observer.observe(root, { childList: true, characterData: true, subtree: true });
	const sizes = new view.ResizeObserver(() => on && soon());
	sizes.observe(root);
	page.addEventListener("pointerdown", onDown, true);
	page.addEventListener("pointermove", onMove, true);
	root.addEventListener("pointerleave", onLeave);
	page.addEventListener("click", onClick, true);
	page.addEventListener("selectionchange", onSelect);
	page.addEventListener("scroll", soon, { capture: true, passive: true });
	view.addEventListener("resize", soon);
	return {
		tell: (told) => {
			if (told.kind === "set") {
				on = told.on;
				places = told.places;
				const kept = new Map<string, Range | Element | null>();
				for (const { id } of places) if (found.has(id)) kept.set(id, found.get(id) ?? null);
				found = kept;
				last = "";
				if (!on) say({ kind: "over", box: null });
				look();
			} else {
				look();
				const place = found.get(told.id);
				const element = place instanceof view.Range ? place.startContainer.parentElement : place;
				if (element != null) reveal(element, told.high);
				soon();
			}
		},
		stop: () => {
			clearTimeout(rest);
			observer.disconnect();
			sizes.disconnect();
			page.removeEventListener("pointerdown", onDown, true);
			page.removeEventListener("pointermove", onMove, true);
			root.removeEventListener("pointerleave", onLeave);
			page.removeEventListener("click", onClick, true);
			page.removeEventListener("selectionchange", onSelect);
			page.removeEventListener("scroll", soon, { capture: true });
			view.removeEventListener("resize", soon);
		},
	};
}
