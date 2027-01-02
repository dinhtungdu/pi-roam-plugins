// What any of them holds at full size, and how a drawing in rows of letters becomes paths: dots on a grid of 22 by 17, each part a
// drawing of its own so that it can move. The first 16 columns are the assistant himself (`character.ts`), the rest is his right hand's.

export const dot = (x: number, y: number): string => `M${x + 0.05} ${y + 0.05}h.9v.9h-.9z`;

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

/** A barista's arm, in his T-shirt. */
export const SLEEVE = `











..............rrss`;

/** A barista's: an espresso cup on its saucer, free or with an answer. */
export const ESPRESSO = `







...............weeew
...............wwwwww
...............wwwww
..............hhhhhhh`;

/** At work, a gooseneck kettle pouring into a dripper on a cup. */
export const KETTLE = `







..............hhh..h
.............hhhhhh
.............hhhhh
..............hhh`;

export const DRIPPER = `












..................wwww
...................ww
..................wwww
..................wwww`;

/** The water from the spout, a dot at a time. */
export const POUR = [dot(20, 9), dot(20, 10), dot(20, 11), dot(20, 12)] as const;

/** Over the cup, with an answer. */
export const HEART = `


................r.r
...............rrrrr
................rrr
.................r`;

/** Under the cup that fell. */
export const SPILL = `















...............eeeeeee`;

export type Dots = readonly (readonly [colour: string, path: string])[];

/** A drawing as one path for each colour, a hair of room between two dots. */
export function dotsOf(drawing: string, down = 1): Dots {
	const paths = new Map<string, string>();
	for (const [y, row] of drawing.split("\n").slice(1).entries())
		for (const [x, colour] of [...row].entries())
			if (colour !== ".") paths.set(colour, `${paths.get(colour) ?? ""}${dot(x, y + down)}`);
	return [...paths];
}
