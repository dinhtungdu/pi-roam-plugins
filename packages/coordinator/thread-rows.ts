// How the lines of threads stand among the rows of the chat (`useThreadRows`): which report the coordinator's words are about,
// which it leads to with a curve, and which rows are threads given work, drawn as one group. Put on the rows for
// `app.module.css`, as an entry's renderer or a call's is told of its own row alone. Read by Pi's marks: `data-row-key` a row,
// `data-transcript-user` a message, `data-transcript-answer="final"` a run's answer. Should those change, nothing is marked.

import { type RefObject, useEffect } from "react";

const ROW = "[data-row-key]";
/** On a report's row: the coordinator's words follow. */
const LEADS = "data-coordinator-leads";
/** On the row of those words, right under it. */
const ABOUT = "data-coordinator-about";
/** On the row of a thread that was given work. */
const HANDED = "data-coordinator-handed-row";

/** What looks after each conversation's rows, and how many of our lines are in it. */
const lists = new Map<Element, { lines: number; readonly observer: MutationObserver }>();

/**
 * Marks the rows of `list`. A report leads to the next answer that says something, unless a person wrote in between (that
 * answer is theirs) or it is "✓" alone. Of reports that came together the last one does.
 */
function mark(list: Element): void {
	let report: Element | undefined;
	let before: Element | undefined;
	for (const row of list.children) {
		for (const name of [LEADS, ABOUT]) row.removeAttribute(name);
		row.toggleAttribute(HANDED, row.querySelector("[data-coordinator-handed]") !== null);
		if (row.childElementCount === 0) continue;
		if (row.querySelector("[data-coordinator-report]") !== null) report = row;
		else if (row.querySelector("[data-transcript-user]") !== null) report = undefined;
		const answer = row.querySelector('[data-transcript-answer="final"]');
		if (answer !== null) {
			const said = answer.querySelector("[data-transcript-markdown]")?.textContent?.trim() ?? "";
			if (report !== undefined && said !== "" && said !== "✓") {
				report.setAttribute(LEADS, "");
				row.toggleAttribute(ABOUT, before === report);
			}
			report = undefined;
		}
		before = row;
	}
}

/** Looks after the rows of the conversation `line` is in, before each paint, as long as it is there. */
export function useThreadRows(line: RefObject<Element | null>): void {
	useEffect(() => {
		const list = line.current?.closest(ROW)?.parentElement;
		if (!list) return;
		let kept = lists.get(list);
		if (kept === undefined) {
			const observer = new MutationObserver(() => mark(list));
			observer.observe(list, {
				childList: true,
				characterData: true,
				subtree: true,
				attributeFilter: ["data-transcript-answer"],
			});
			kept = { lines: 0, observer };
			lists.set(list, kept);
		}
		const mine = kept;
		mine.lines += 1;
		mark(list);
		return () => {
			mine.lines -= 1;
			if (mine.lines > 0) return;
			mine.observer.disconnect();
			lists.delete(list);
			for (const row of list.children) for (const name of [LEADS, ABOUT, HANDED]) row.removeAttribute(name);
		};
	}, [line]);
}
