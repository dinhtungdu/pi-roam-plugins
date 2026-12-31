// The pages on the screen. Pi gives a plugin no place in a page's own bar, so they are found by the marks Pi puts on them, and this is
// the one file that knows those: where they look otherwise some day, the row of icons is gone, and nothing else breaks.
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Page } from "./page-tools.ts";

/** A page with the bar over it. */
export type Barred = Page & { readonly bar: HTMLElement };

const PAGE = { widget: "iframe", document: "[data-markdown-documents-text]" } as const;
const VIEWS = "[data-html-widgets-view],[data-markdown-documents-view]";

const ids = new WeakMap<Element, number>();
let count = 0;
const idOf = (element: Element): number => {
	const id = ids.get(element) ?? ++count;
	ids.set(element, id);
	return id;
};

/** The place the address names (a session's or a workspace's), and the thing it shows whole. */
function addressed(): { readonly workspace: string | undefined; readonly thing: string | undefined } {
	const parts = location.pathname.split("/").filter((part) => part !== "");
	const at = parts.indexOf("w");
	if (at < 0) return { workspace: undefined, thing: undefined };
	const isId = (part: string | undefined) => part !== undefined && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(part);
	let end = at + 1;
	while (isId(parts[end])) end++;
	return { workspace: parts[end - 1], thing: parts[end] === "t" && isId(parts[end + 1]) ? parts[end + 1] : undefined };
}

/** Whether it is a page of its own, not one in a session's tab, whose menu has what can be done with the thing. */
export const isAlone = ({ view }: Page): boolean => view.closest("[data-coding-view]") === null;

export function pagesNow(): Barred[] {
	const { workspace, thing: whole } = addressed();
	if (workspace === undefined) return [];
	return [...document.querySelectorAll<HTMLElement>(VIEWS)].flatMap((view) => {
		const pane = view.closest<HTMLElement>("[data-coding-view]")?.dataset.codingView;
		const thing = pane?.startsWith("thing:") ? pane.slice("thing:".length) : pane === undefined ? whole : undefined;
		const bar = view.firstElementChild;
		if (thing === undefined || !(bar instanceof HTMLElement)) return [];
		const kind = view.hasAttribute("data-html-widgets-view") ? "widget" : "document";
		return [
			{
				key: `${thing}:${idOf(view)}`,
				kind,
				workspace: workspace as WorkspaceId,
				thing: thing as ThingId,
				view,
				bar,
				page: () => view.querySelector<HTMLElement>(PAGE[kind]),
			} as const,
		];
	});
}
