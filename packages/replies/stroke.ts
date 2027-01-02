// The shape of one sweep of a highlighter over a line of words, as an SVG path. Pure: the same line always gets the same
// stroke, so it stays still as the page draws it again.

/** About how far apart an edge of a stroke bends. */
const BEND = 90;

/**
 * The sweep over a line `w` wide and `h` high, the words' line `at`, as a chisel tip leaves it: flat ink, as high as the
 * line, running a little past the words. The tip is held at a slant, so both round ends lean, and it presses less as the
 * hand moves on, so the stroke thins a little towards its end.
 */
export function strokeOf(w: number, h: number, at: number): string {
	const random = randomOf(w * 31 + at * 977 + 7);
	/** Between `from` and `to`. */
	const some = (from: number, to: number) => from + random() * (to - from);
	const n = (value: number) => Math.round(value * 100) / 100;
	const start = -h * some(0.06, 0.12);
	const end = w + h * some(0.22, 0.32);
	const lean = h * some(0.2, 0.26);
	const thick = h * some(0.97, 1.02);
	const thin = h * some(0.82, 0.9);
	// The middle of the stroke, at either end: the hand drifts up a little as it goes.
	const from = h * some(0.5, 0.54);
	const to = h * some(0.44, 0.5);
	const topLeft = { x: start + lean, y: from - thick / 2 };
	const topRight = { x: end, y: to - thin / 2 };
	const bottomRight = { x: end - lean, y: to + thin / 2 };
	const bottomLeft = { x: start, y: from + thick / 2 };
	const round = (size: number) => size * some(0.4, 0.46);
	return [
		`M${n(topLeft.x)} ${n(topLeft.y)}`,
		edge(topLeft, topRight),
		`C${n(topRight.x + round(thin))} ${n(topRight.y)} ${n(bottomRight.x + round(thin))} ${n(bottomRight.y)} ${n(bottomRight.x)} ${n(bottomRight.y)}`,
		edge(bottomRight, bottomLeft),
		`C${n(bottomLeft.x - round(thick))} ${n(bottomLeft.y)} ${n(topLeft.x - round(thick))} ${n(topLeft.y)} ${n(topLeft.x)} ${n(topLeft.y)}`,
		"Z",
	].join("");

	/** A long edge from one corner to another, nearly straight: a hand's slow wave. */
	function edge(from: Point, to: Point): string {
		const bends = Math.max(1, Math.round(Math.abs(to.x - from.x) / BEND));
		const points = Array.from({ length: bends }, (_, index) => {
			const part = (index + 0.5) / bends;
			const way = index % 2 === 0 ? -1 : 1;
			return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part + way * some(0.2, 0.8) };
		});
		// Through the middles between the bends, so the wave has no corner.
		return points
			.map((point, index) => {
				const next = points[index + 1];
				const end = next === undefined ? to : { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
				return `Q${n(point.x)} ${n(point.y)} ${n(end.x)} ${n(end.y)}`;
			})
			.join("");
	}
}

type Point = { readonly x: number; readonly y: number };

/** Numbers from 0 to 1 that look random and follow from `seed` (mulberry32). */
function randomOf(seed: number): () => number {
	let state = seed | 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
	};
}
