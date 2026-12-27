// A place in the row over the message field where Coding has the subagents' bar, the bolt, people's names and Share. Pi
// offers no slot there, so an element of ours stands among its own, in the row's flow: nothing is laid over anything.
// It shows only where it fits whole between what is there.
import { useLayoutEffect, useState } from "react";

const DOCK = "[data-main-foot]";
const CHIP = "[data-subagents-summary]";
/** Clear of what stands beside it (px). */
const APART = 12;

/** The row of `dock`: what stands before its composer, while something of Coding's is in it. */
function rowOf(dock: Element): HTMLElement | undefined {
	const before = dock.querySelector(":scope > [data-composer]")?.previousElementSibling;
	return before instanceof HTMLElement && before.childElementCount > 0 ? before : undefined;
}

/** How much of the dock's width the row has when it is there for its own sake; beside a phone's small message box (Studio's) less. */
const share = (row: Element) => (row.closest('[data-studio-chat="rest"]') === null ? 0.75 : 0.6);

/** Shows `place` in `row` if it can stand there without a neighbour giving way. */
function fit(place: HTMLElement, row: HTMLElement, dock: Element): void {
	place.hidden = true;
	const box = row.getBoundingClientRect();
	// Hidden with nothing in it, or drawn in to one end for what others put beside it.
	if (box.width < dock.clientWidth * share(row)) return;
	const shown = [...row.children].filter((one) => one !== place && one.getClientRects().length > 0);
	const chip = row.querySelector(CHIP);
	const before = [...shown.filter((one) => chip === null || !one.contains(chip)), ...(chip === null ? [] : [chip])];
	const were = before.map((one) => one.getBoundingClientRect());
	place.hidden = false;
	const own = place.getBoundingClientRect();
	const line = place.firstElementChild?.getBoundingClientRect();
	const now = before.map((one) => one.getBoundingClientRect());
	const clear = now.every(
		(one) => one.right + APART <= (line ?? own).left + 0.5 || one.left >= (line ?? own).right + APART - 0.5,
	);
	const still = now.every((one, nth) => {
		const was = were[nth] as DOMRect;
		return (
			Math.abs(one.width - was.width) < 1 && Math.abs(one.top - was.top) < 1 && Math.abs(one.right - was.right) < 1
		);
	});
	const within = line !== undefined && line.left >= box.left - 1 && line.right <= box.right + 1;
	place.hidden = !(clear && still && within && Math.abs(row.getBoundingClientRect().height - box.height) < 1);
}

/** The element to draw in, for a part of the composer that `anchor` stands in; `words`: what it says. */
export function usePlaceInRow(anchor: HTMLElement | null, words: string, className: string): HTMLElement | undefined {
	const [place, setPlace] = useState<HTMLElement>();
	useLayoutEffect(() => {
		const dock = anchor?.closest(DOCK);
		if (!dock) return;
		const made = document.createElement("div");
		made.className = className;
		made.hidden = true;
		let row: HTMLElement | undefined;
		const look = () => {
			if (row !== undefined && made.parentElement === row) fit(made, row, dock);
		};
		const sizes = new ResizeObserver(look);
		const inRow = new MutationObserver((all) => {
			if (all.every(({ target }) => made.contains(target))) return;
			follow();
			look();
		});
		const follow = () => {
			sizes.disconnect();
			for (const one of row?.children ?? []) if (one !== made) sizes.observe(one);
			sizes.observe(dock);
			if (row !== undefined) sizes.observe(row);
		};
		const find = () => {
			const found = rowOf(dock);
			if (found === row && (row === undefined || made.parentElement === row)) return;
			row = found;
			inRow.disconnect();
			made.remove();
			if (row === undefined) return;
			// After the subagents' bar, before what stands at the end.
			row.insertBefore(made, row.children[1] ?? null);
			inRow.observe(row, { childList: true, characterData: true, subtree: true });
			follow();
			look();
		};
		const inDock = new MutationObserver(find);
		inDock.observe(dock, { childList: true });
		find();
		setPlace(made);
		return () => {
			for (const one of [sizes, inRow, inDock]) one.disconnect();
			made.remove();
			setPlace(undefined);
		};
	}, [anchor, className]);
	// Its words are in it by now, and may be longer than those before.
	useLayoutEffect(() => {
		const dock = anchor?.closest(DOCK);
		if (words !== "" && place?.parentElement && dock) fit(place, place.parentElement, dock);
	}, [anchor, place, words]);
	return place;
}
