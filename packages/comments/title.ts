// What a comment's place is called: its words, else what it is.
import type { MessageData } from "@earendil-works/pi-roam/v1";
import type { Anchor } from "./contract.ts";
import { messages } from "./messages.ts";
import { placeOf } from "./on-board.ts";

/** A board's shapes by how Pi draws them. */
const SHAPES = {
	rect: "box",
	ellipse: "circle",
	path: "drawing",
	g: "line",
	spot: "spot",
	foreignObject: "note",
} as const;

export function titleOf(anchor: Anchor, text: (message: MessageData) => string): string {
	if (anchor.quote !== "") return anchor.quote;
	const shape = placeOf(anchor) === undefined ? undefined : SHAPES[anchor.tag as keyof typeof SHAPES];
	return text(messages.message(shape ?? "picture"));
}
