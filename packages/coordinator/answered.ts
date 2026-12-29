// Which of the coordinator's answers are about a thread's report (`useAnswers`): each is marked, and `app.module.css` hangs it
// from the report. Read from the rows Pi drew, as an entry's renderer is told of its own entry alone, by Pi's marks on them:
// `data-transcript-user` a message, `data-transcript-answer="final"` a run's answer. Should those change, none is marked.

import { type RefObject, useEffect } from "react";

const ROW = "[data-row-key]";
const ABOUT = "data-coordinator-about";

/** What looks after each conversation's rows, and how many reports are in it. */
const lists = new Map<Element, { reports: number; readonly observer: MutationObserver }>();

/**
 * Marks the answers in `list` that come after a report and say something: no person wrote in between (their answer is
 * theirs), and it isn't "✓" alone. Reports that came together share theirs.
 */
function mark(list: Element): void {
	let reported = false;
	for (const row of list.children) {
		if (row.querySelector("[data-coordinator-report]") !== null) reported = true;
		else if (row.querySelector("[data-transcript-user]") !== null) reported = false;
		const answer = row.querySelector('[data-transcript-answer="final"]');
		const said = reported ? (answer?.querySelector("[data-transcript-markdown]")?.textContent?.trim() ?? "") : "";
		row.toggleAttribute(ABOUT, said !== "" && said !== "✓");
		if (answer !== null) reported = false;
	}
}

/** Looks after the answers in the conversation `report` is in, before each paint, as long as it is there. */
export function useAnswers(report: RefObject<Element | null>): void {
	useEffect(() => {
		const list = report.current?.closest(ROW)?.parentElement;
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
			kept = { reports: 0, observer };
			lists.set(list, kept);
			mark(list);
		}
		const mine = kept;
		mine.reports += 1;
		return () => {
			mine.reports -= 1;
			if (mine.reports > 0) return;
			mine.observer.disconnect();
			lists.delete(list);
			for (const row of list.children) row.removeAttribute(ABOUT);
		};
	}, [report]);
}
