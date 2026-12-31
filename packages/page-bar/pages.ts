// The pages on the screen. Pi gives a plugin no place in a page's own bar, so Pi's are found by the marks it puts on them,
// and this is the one file that knows those: where they look otherwise some day, the row of icons is gone, and nothing else breaks.
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Page } from "./page-tools.ts";

/** A page with the bar over it. */
export type Barred = Page & { readonly bar: HTMLElement };

/** What says that a view is a page: the view's mark, where the icons go in it, and what holds the page itself. */
type Kind = { readonly view: string; readonly row?: string; readonly content: string };

/**
 * Any plugin's view is one by carrying these marks (README, "For other plugins"); Pi's own have none, so theirs are written here. The
 * first mark may hold the thing's id, where neither the tab nor the address says it.
 */
const KINDS: readonly Kind[] = [
	{ view: "data-page-view", row: "[data-page-row]", content: "[data-page-content]" },
	{ view: "data-html-widgets-view", content: "iframe" },
	{ view: "data-markdown-documents-view", content: "[data-markdown-documents-text]" },
	{ view: "data-canvas", content: "[data-canvas-surface]" },
];
const ISID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;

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
	const isId = (part: string | undefined) => part !== undefined && ISID.test(part);
	let end = at + 1;
	while (isId(parts[end])) end++;
	return { workspace: parts[end - 1], thing: parts[end] === "t" && isId(parts[end + 1]) ? parts[end + 1] : undefined };
}

/** The pages the screen shows now. */
export function pagesNow(): Barred[] {
	const { workspace, thing: whole } = addressed();
	if (workspace === undefined) return [];
	return KINDS.flatMap(({ view: mark, row, content }) =>
		[...document.querySelectorAll<HTMLElement>(`[${mark}]`)].flatMap((view) => {
			const pane = view.closest<HTMLElement>("[data-coding-view]")?.dataset.codingView;
			const placed = pane?.startsWith("thing:")
				? pane.slice("thing:".length)
				: pane === undefined
					? whole
					: undefined;
			const said = view.getAttribute(mark) ?? "";
			const thing = ISID.test(said) ? said : placed;
			const bar = (row === undefined ? null : view.querySelector(row)) ?? view.firstElementChild;
			if (thing === undefined || !(bar instanceof HTMLElement)) return [];
			const page = () => view.querySelector<HTMLElement>(content);
			return [
				{
					key: `${thing}:${idOf(view)}`,
					kind: page() instanceof HTMLIFrameElement || content === "iframe" ? "frame" : "text",
					workspace: workspace as WorkspaceId,
					thing: thing as ThingId,
					view,
					bar,
					page,
				} as const,
			];
		}),
	);
}
