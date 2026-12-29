// Whether the coordinator wrote something about a report (`useAnswered`): read from the rows Pi drew after it, as an
// entry's renderer is told of its own entry alone. By Pi's marks on a row: `data-transcript-user` a message,
// `data-transcript-answer="final"` a run's answer. Should they change, no report counts as answered.

import { type RefObject, useCallback, useSyncExternalStore } from "react";

const ROW = "[data-row-key]";
const REPORT = "[data-coordinator-report]";

/** Those to tell when a conversation's rows change, with what looks after them: one per list, however many reports. */
const lists = new Map<Element, { readonly tell: Set<() => void>; readonly observer: MutationObserver }>();

function follow(list: Element, tell: () => void): () => void {
	let kept = lists.get(list);
	if (kept === undefined) {
		const all = new Set<() => void>();
		const observer = new MutationObserver(() => {
			for (const each of all) each();
		});
		observer.observe(list, {
			childList: true,
			characterData: true,
			subtree: true,
			attributeFilter: ["data-transcript-answer"],
		});
		kept = { tell: all, observer };
		lists.set(list, kept);
	}
	const { tell: all, observer } = kept;
	all.add(tell);
	return () => {
		all.delete(tell);
		if (all.size > 0) return;
		observer.disconnect();
		lists.delete(list);
	};
}

/**
 * Whether the next answer after `report`'s row is about it and says something: no person wrote in between (their answer is
 * theirs), and it isn't "✓" alone. Reports that came together share theirs.
 */
function isAnswered(report: Element | null): boolean {
	for (let row = report?.closest(ROW)?.nextElementSibling; row; row = row.nextElementSibling) {
		if (row.querySelector("[data-transcript-user]") !== null && row.querySelector(REPORT) === null) return false;
		const answer = row.querySelector('[data-transcript-answer="final"]');
		if (answer === null) continue;
		const said = answer.querySelector("[data-transcript-markdown]")?.textContent?.trim() ?? "";
		return said !== "" && said !== "✓";
	}
	return false;
}

/** Whether the report drawn in `report` led to an answer (see `isAnswered`). */
export function useAnswered(report: RefObject<Element | null>): boolean {
	const subscribe = useCallback(
		(tell: () => void) => {
			const list = report.current?.closest(ROW)?.parentElement;
			return list ? follow(list, tell) : () => {};
		},
		[report],
	);
	return useSyncExternalStore(subscribe, () => isAnswered(report.current));
}
