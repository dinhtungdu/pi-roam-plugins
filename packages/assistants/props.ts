// What any of them holds at full size, and how a drawing in rows of letters becomes paths: dots on a grid of 22 by 17, each part a
// drawing of its own so that it can move. The first 16 columns are the assistant himself (`character.ts`), the rest is his right hand's.

/** His arm held out, with a tray, a cup or nothing on it. */
export const ARM = `











..............kkss`;

export const TRAY = `










..............ggggggg`;

export const COVER = `





.................g
...............hhhhh
..............hhwhhhh
..............hwhhhhh
..............hhhhhhh`;

export const LETTER = `







...............wbbbw
...............bwbwb
...............bbwbb`;

export const CUP = `







...............bbbb
...............bbbbb
...............bbbbb
..............hhhhhh`;

export type Dots = readonly (readonly [colour: string, path: string])[];

/** A drawing as one path for each colour, a hair of room between two dots. */
export function dotsOf(drawing: string, down = 1): Dots {
	const paths = new Map<string, string>();
	for (const [y, row] of drawing.split("\n").slice(1).entries())
		for (const [x, colour] of [...row].entries())
			if (colour !== ".") paths.set(colour, `${paths.get(colour) ?? ""}${dot(x, y + down)}`);
	return [...paths];
}

export const dot = (x: number, y: number): string => `M${x + 0.05} ${y + 0.05}h.9v.9h-.9z`;
