// The pages on the screen that can be commented on. Pi gives a plugin no place in a page's own bar, so they are found by the marks Pi
// puts on them, and this is the one file that knows those: where they look otherwise some day, there are no comments, and nothing else breaks.
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";

export type Page = {
	readonly key: string;
	readonly kind: "widget" | "document";
	readonly workspace: WorkspaceId;
	readonly thing: ThingId;
	/** The view, and the bar over it. */
	readonly view: HTMLElement;
	readonly bar: HTMLElement;
};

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

export function pagesNow(): Page[] {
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
			} as const,
		];
	});
}
