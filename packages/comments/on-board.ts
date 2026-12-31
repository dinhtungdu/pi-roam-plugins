// A place on a board as an anchor: a shape by its id, or an empty spot by the board's own units. Kept in the anchor's path, as a page's
// part is.
import type { Anchor } from "./contract.ts";

const ITEM = "item:";
const SPOT = "spot:";
const NOWHERE = { before: "", after: "", section: "" } as const;

export const itemAt = (id: string, tag: string, name: string): Anchor => ({
	...NOWHERE,
	kind: "part",
	quote: name,
	tag,
	path: `${ITEM}${id}`,
});
export const spotAt = (x: number, y: number): Anchor => ({
	...NOWHERE,
	kind: "part",
	quote: "",
	tag: "spot",
	path: `${SPOT}${Math.round(x)},${Math.round(y)}`,
});

export type OnBoard =
	| { readonly kind: "item"; readonly id: string }
	| { readonly kind: "spot"; readonly x: number; readonly y: number };

/** Where on a board `anchor` is; `undefined` for a place in a page. */
export function placeOf({ path }: Anchor): OnBoard | undefined {
	if (path.startsWith(ITEM)) return { kind: "item", id: path.slice(ITEM.length) };
	if (!path.startsWith(SPOT)) return undefined;
	const [x = 0, y = 0] = path.slice(SPOT.length).split(",").map(Number);
	return { kind: "spot", x, y };
}
