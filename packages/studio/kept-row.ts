// The row a person reads stays where it is as Pi draws older ones over it. Pi leaves that to the browser, and Safari's own
// keeping (27) can be off for a whole visit once the list was made higher or lower as the chat opened, as a phone's foot does
// (`chat-foot.tsx`): he stays near the top then, so Pi draws the next ones, and is thrown up again and again. Where the browser
// keeps the row nothing is done here.
import { useEffect } from "react";

const LIST = "[data-transcript-scroller]";
/** Whoever moved the list within this many milliseconds may be moving it still: an iPhone stops a flick at a write. */
const RESTS_MS = 120;
/** As near as this to its end a list is at it, and Pi has it follow: its own measure (`list/plain-list.tsx`). */
const AT_END = 4;
/** One of the rows may go as others come: the next one is held then. */
const ROWS = 4;

type Row = { readonly element: HTMLElement; readonly anchor: string | undefined; readonly top: number };

class Kept {
	readonly #list: HTMLElement;
	readonly #box: HTMLElement;
	readonly #resized: ResizeObserver;
	#rows: readonly Row[] = [];
	#high = 0;
	#at = 0;
	#moved = 0;

	constructor(list: HTMLElement, box: HTMLElement) {
		this.#list = list;
		this.#box = box;
		// After the list is laid out and before it is painted; Pi's own look at it, which is older, comes first.
		this.#resized = new ResizeObserver(() => {
			if (this.#isMoving()) this.#read();
			else this.#putBack();
		});
		this.#resized.observe(box, { box: "border-box" });
		this.moves();
	}

	/** Somebody moves the list, or something in it is pressed. */
	moves(): void {
		this.#moved = performance.now();
		this.#read();
	}

	scrolled(): void {
		// Rows came or went in the same frame: their own look follows.
		if (this.#high !== this.#box.offsetHeight) return;
		// The browser has kept the row itself.
		if (Math.abs(this.#off() ?? AT_END) <= 1) return;
		this.moves();
	}

	stop(): void {
		this.#resized.disconnect();
	}

	#isMoving(): boolean {
		const { restoring, scrollWanted } = this.#list.dataset;
		// Pi puts a list back too, at Back and at a reload.
		if (restoring !== undefined || scrollWanted !== undefined) return true;
		// Where the list hasn't gone on since, only its rows have.
		return performance.now() - this.#moved < RESTS_MS && this.#list.scrollTop !== this.#at;
	}

	#read(): void {
		const list = this.#list;
		this.#high = this.#box.offsetHeight;
		this.#at = list.scrollTop;
		// Before Safari 27 Pi has a list count from its end, below 0.
		const end = list.dataset.reversed === undefined ? list.scrollHeight - list.clientHeight : 0;
		this.#rows = end - list.scrollTop <= AT_END ? [] : this.#seen();
	}

	/** The first rows in sight that have any height. */
	#seen(): readonly Row[] {
		const from = this.#list.getBoundingClientRect().top;
		const rows = this.#box.children;
		let [low, high] = [0, rows.length];
		while (low < high) {
			const middle = (low + high) >> 1;
			if ((rows[middle]?.getBoundingClientRect().bottom ?? 0) <= from) low = middle + 1;
			else high = middle;
		}
		const seen: Row[] = [];
		for (let at = low; at < rows.length && seen.length < ROWS; at++) {
			const element = rows[at] as HTMLElement;
			const { top, height } = element.getBoundingClientRect();
			if (height > 0 && element.dataset.rowKey !== "edge")
				seen.push({ element, anchor: element.dataset.scrollAnchor, top: top - from });
		}
		return seen;
	}

	/** How far the row read is from where it was; `undefined` with none. */
	#off(): number | undefined {
		// A row drawn for another entry than before is another.
		const row = this.#rows.find((one) => one.element.isConnected && one.element.dataset.scrollAnchor === one.anchor);
		return row && row.element.getBoundingClientRect().top - this.#list.getBoundingClientRect().top - row.top;
	}

	#putBack(): void {
		const off = this.#off();
		if (off !== undefined && Math.abs(off) > 1) this.#list.scrollTop += off;
		this.#read();
	}
}

export function KeptRow() {
	useEffect(() => {
		const all = new Map<HTMLElement, Kept>();
		const listening = new AbortController();
		const how = { signal: listening.signal, capture: true, passive: true };
		const listOf = ({ target }: Event) => (target instanceof Element ? target.closest<HTMLElement>(LIST) : null);
		document.addEventListener(
			"scroll",
			(event) => {
				const list = event.target;
				if (!(list instanceof HTMLElement) || !list.matches(LIST)) return;
				const kept = all.get(list);
				if (kept !== undefined) return kept.scrolled();
				for (const [gone, kept] of all) {
					if (gone.isConnected) continue;
					kept.stop();
					all.delete(gone);
				}
				if (list.firstElementChild instanceof HTMLElement) all.set(list, new Kept(list, list.firstElementChild));
			},
			how,
		);
		for (const type of ["wheel", "touchmove", "click", "keydown"])
			document.addEventListener(
				type,
				(event) => {
					const list = listOf(event);
					for (const [one, kept] of all) if (list === null || one === list) kept.moves();
				},
				how,
			);
		return () => {
			listening.abort();
			for (const kept of all.values()) kept.stop();
		};
	}, []);
	return null;
}
