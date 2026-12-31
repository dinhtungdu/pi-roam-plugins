// The eyes of the layer on a board, in place of `probe.ts`: a comment there is on a shape, by the id it keeps however it is moved, sized
// or rewritten, or on an empty spot, by the board's own units. While comments are on nothing is drawn: a press picks, and a drag, one
// finger's or two, moves and zooms the board by the wheel it listens to. It knows the board by Pi's marks (`plugins/canvas`).
import type { Anchor } from "./contract.ts";
import { itemAt, placeOf, spotAt } from "./on-board.ts";
import type { Box, Probe, Seen, Told } from "./probe.ts";

/** How far a finger or the mouse goes before it is a drag, and how near a thin line is hit. */
const DRAG = 6;
const NEAR = { mouse: 6, touch: 16 } as const;
/** A frame round most of the board is no part to press: inside it is empty. */
const WHOLE = 0.5;
/** The board's zoom for a wheel turned with Ctrl (`gestures.ts`): e to the power of this for each. */
const ZOOM = 0.01;

type At = { readonly x: number; readonly y: number };

export function boardProbe(root: SVGSVGElement, say: (seen: Seen) => void): Probe {
	let on = false;
	let places: Extract<Told, { readonly kind: "set" }>["places"] = [];
	let last = "";
	let queued = 0;
	const canvas = () => root.querySelector<SVGGElement>(":scope > g");
	const items = () => [...root.querySelectorAll<SVGGraphicsElement>("[data-item]")];
	const byId = (id: string) => items().find((one) => one.dataset.item === id);
	/** A text's box is its words', not the room Pi gives them. */
	const boxOf = (item: Element): Box => {
		let { x, y, width: w, height: h } = item.getBoundingClientRect();
		if (item.localName === "foreignObject" && item.textContent !== "") {
			const range = document.createRange();
			range.selectNodeContents(item);
			({ x, y, width: w, height: h } = range.getBoundingClientRect());
		}
		return { x, y, w, h };
	};
	const within = ({ x, y, w, h }: Box, at: At) => at.x >= x && at.x <= x + w && at.y >= y && at.y <= y + h;
	const middle = ({ x, y, w, h }: Box): At => ({ x: x + w / 2, y: y + h / 2 });
	const placed = (anchor: Anchor): Box | null => {
		const place = placeOf(anchor);
		if (place === undefined) return null;
		if (place.kind === "item") {
			const item = byId(place.id);
			return item === undefined ? null : boxOf(item);
		}
		const to = canvas()?.getScreenCTM();
		if (to == null) return null;
		const { x, y } = new DOMPoint(place.x, place.y).matrixTransform(to);
		return { x, y, w: 0, h: 0 };
	};
	const look = () => {
		queued = 0;
		const now: Record<string, readonly Box[] | null> = {};
		if (on)
			for (const { id, anchor } of places) {
				const box = placed(anchor);
				now[id] = box === null ? null : [box];
			}
		const said = JSON.stringify(now);
		if (said === last) return;
		last = said;
		say({ kind: "places", places: now });
	};
	const soon = () => {
		if (on && queued === 0) queued = requestAnimationFrame(look);
	};
	/** The shape at `at`: the one hit, else the one a little beside, else the smallest box or circle around it. */
	const hit = (at: At, near: number): Element | undefined => {
		for (const [dx, dy] of [
			[0, 0],
			[near, 0],
			[-near, 0],
			[0, near],
			[0, -near],
		] as const) {
			const found = document.elementFromPoint(at.x + dx, at.y + dy)?.closest("[data-item]");
			if (found != null && root.contains(found)) return found;
		}
		const all = root.getBoundingClientRect();
		const size = ({ w, h }: Box) => w * h;
		return items()
			.filter(({ localName }) => localName === "rect" || localName === "ellipse")
			.map((item) => ({ item, box: boxOf(item) }))
			.filter(({ box }) => within(box, at) && size(box) < all.width * all.height * WHOLE)
			.sort((a, b) => size(a.box) - size(b.box))[0]?.item;
	};
	/** What a shape is called: its own words, else those that stand in it. */
	const nameOf = (item: Element): string => {
		const own = item.textContent?.trim();
		const box = boxOf(item);
		const inside = items().filter((one) => one.localName === "foreignObject" && within(box, middle(boxOf(one))));
		const words = own || (item.localName === "g" ? "" : inside.map((one) => one.textContent).join(" "));
		return words.replace(/\s+/g, " ").trim().slice(0, 600);
	};
	const pick = (at: At, near: number) => {
		const item = hit(at, near);
		if (item !== undefined)
			return say({
				kind: "pressed",
				anchor: itemAt((item as SVGElement).dataset.item ?? "", item.localName, nameOf(item)),
				boxes: [boxOf(item)],
			});
		const from = canvas()?.getScreenCTM()?.inverse();
		if (from === undefined) return say({ kind: "nothing" });
		const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(from);
		say({ kind: "pressed", anchor: spotAt(x, y), boxes: [{ ...at, w: 0, h: 0 }] });
	};

	const move = (at: At, by: At) => turn({ clientX: at.x, clientY: at.y, deltaX: -by.x, deltaY: -by.y });
	const turn = (wheel: WheelEventInit) =>
		root.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ...wheel }));
	const down = new Map<number, At>();
	let from: At | undefined;
	let dragged = false;
	let near: number = NEAR.mouse;
	const spread = () => {
		const [a, b] = [...down.values()];
		if (a === undefined || b === undefined) return undefined;
		return { at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, wide: Math.hypot(a.x - b.x, a.y - b.y) };
	};
	const ours = (event: Event) => on && event.target instanceof Node && root.contains(event.target);
	const onDown = (event: PointerEvent) => {
		if (!ours(event) || event.button !== 0) return;
		event.stopImmediatePropagation();
		near = event.pointerType === "mouse" ? NEAR.mouse : NEAR.touch;
		if (down.size === 0) {
			from = { x: event.clientX, y: event.clientY };
			dragged = false;
		} else dragged = true;
		down.set(event.pointerId, { x: event.clientX, y: event.clientY });
	};
	const onMove = (event: PointerEvent) => {
		const was = down.get(event.pointerId);
		const at = { x: event.clientX, y: event.clientY };
		if (was === undefined) {
			if (!on || event.pointerType !== "mouse") return;
			const item = ours(event) ? hit(at, NEAR.mouse) : undefined;
			return say({ kind: "over", box: item === undefined ? null : boxOf(item) });
		}
		event.stopImmediatePropagation();
		if (from !== undefined && !dragged && Math.hypot(at.x - from.x, at.y - from.y) > DRAG) {
			dragged = true;
			say({ kind: "over", box: null });
		}
		const before = spread();
		down.set(event.pointerId, at);
		const after = spread();
		if (before !== undefined && after !== undefined) {
			move(after.at, { x: after.at.x - before.at.x, y: after.at.y - before.at.y });
			if (before.wide > 0 && after.wide > 0)
				turn({
					clientX: after.at.x,
					clientY: after.at.y,
					deltaY: -Math.log(after.wide / before.wide) / ZOOM,
					ctrlKey: true,
				});
		} else if (dragged) move(at, { x: at.x - was.x, y: at.y - was.y });
	};
	const onUp = (event: PointerEvent) => {
		if (!down.delete(event.pointerId)) return;
		event.stopImmediatePropagation();
	};
	const onClick = (event: MouseEvent) => {
		if (!ours(event)) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		if (!dragged) pick({ x: event.clientX, y: event.clientY }, near);
	};
	const onLeave = () => on && say({ kind: "over", box: null });
	const changes = new MutationObserver(soon);
	changes.observe(root, { attributes: true, childList: true, characterData: true, subtree: true });
	const sizes = new ResizeObserver(soon);
	sizes.observe(root);
	const listening = new AbortController();
	const early = { capture: true, signal: listening.signal } as const;
	document.addEventListener("pointerdown", onDown, early);
	document.addEventListener("pointermove", onMove, early);
	document.addEventListener("pointerup", onUp, early);
	document.addEventListener("pointercancel", onUp, early);
	document.addEventListener("click", onClick, early);
	root.addEventListener("pointerleave", onLeave, { signal: listening.signal });
	window.addEventListener("resize", soon, { signal: listening.signal });
	return {
		tell: (told) => {
			if (told.kind === "set") {
				({ on, places } = told);
				last = "";
				down.clear();
				if (!on) say({ kind: "over", box: null });
				return look();
			}
			const anchor = places.find(({ id }) => id === told.id)?.anchor;
			const box = anchor === undefined ? null : placed(anchor);
			if (box === null) return;
			const all = root.getBoundingClientRect();
			const at = middle(box);
			const lowest = all.y + all.height * (told.high ? 0.35 : 0.8);
			if (box.x >= all.x && box.x + box.w <= all.right && box.y >= all.y && box.y + box.h <= lowest) return;
			const to = { x: all.x + all.width / 2, y: all.y + all.height * (told.high ? 0.2 : 0.4) };
			move(to, { x: to.x - at.x, y: to.y - at.y });
		},
		stop: () => {
			on = false;
			cancelAnimationFrame(queued);
			listening.abort();
			changes.disconnect();
			sizes.disconnect();
		},
	};
}
