// What other plugins add to the row of icons on an open page. A tool says which buttons it has there and what a press does; the
// row alone decides how they look and where they stand. Other plugins have a copy of this (README, "For other plugins"); while
// this one is off, nobody draws them.
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";

/** A page or document on the screen, of whatever kind of thing. */
export type Page = {
	/** Its own among those on the screen: one thing may be there twice. */
	readonly key: string;
	/** How the page is there: in a frame of its own that Pi's bridge for widgets answers in (`run`), or as text on this page. */
	readonly kind: "frame" | "text";
	/** Where it is seen: the session, or the place. */
	readonly workspace: WorkspaceId;
	readonly thing: ThingId;
	/** The view: its bar, and the page under it. */
	readonly view: HTMLElement;
	/** The page itself: its frame, or the element with its text. */
	readonly page: () => HTMLElement | null;
};

export type PageButton = {
	/** Its own among its tool's; the button carries it as `data-page-button`. */
	readonly id: string;
	readonly label: string;
	readonly Icon: ComponentType;
	/** In the row, or behind its "…". */
	readonly place: "row" | "more";
	/** For one that turns something on: whether it is. */
	readonly on?: boolean;
	/** A small number on it; 0 shows none. */
	readonly count?: number;
	readonly onPress: () => void;
};

/**
 * There for each page on the screen, as long as that is. Tells its buttons with `onButtons`, at first and at each change; what it draws
 * itself stands nowhere of its own, so it draws in a portal, or nothing.
 */
export type PageTool = ComponentType<{
	readonly page: Page;
	readonly onButtons: (buttons: readonly PageButton[]) => void;
}>;

/** What the names of all tools begin with, among the components plugins offer each other. */
export const PAGE_TOOLS = "tung.page-bar.tool.";

/** `tool` as the web facet of plugin `whose` contributes it, to Pi's own `Components`: `Components` is there also while this plugin isn't. */
export const pageTool = (whose: string, tool: PageTool): ReturnType<typeof componentOf> =>
	componentOf(
		{ name: `${PAGE_TOOLS}${whose}` },
		tool as (props: Parameters<Extract<PageTool, (...args: never) => ReactNode>>[0]) => ReactNode,
	);
