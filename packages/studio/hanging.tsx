// Who hangs in a phone's bar (`dock-character.ts`): grey and half behind the page above, until its app is the one shown. Then it comes
// down in its colours, each in its own way. Decoration: the link it is in says the app.
import { type CSSProperties, useLayoutEffect, useRef } from "react";
import type { DockCharacter } from "./dock-character.ts";
import styles from "./hanging.module.css";

/** How far up it hangs (px), as `--away` in the style sheet. */
const AWAY = -20;
const GOES_MS = 220;

type At = readonly [offset: number, y: number, turned?: number, wide?: number, high?: number];

const COMES: Readonly<Record<DockCharacter["comes"], { readonly ms: number; readonly by: readonly At[] }>> = {
	swinging: {
		ms: 900,
		by: [
			[0.26, 3],
			[0.42, -3, 9],
			[0.58, 0, -7],
			[0.72, 0, 5],
			[0.87, 0, -2],
		],
	},
	lowered: {
		ms: 600,
		by: [
			[0.12, -15],
			[0.24, -15],
			[0.36, -10],
			[0.48, -10],
			[0.6, -4],
			[0.72, -4],
			[0.84, 2],
		],
	},
	darting: {
		ms: 660,
		by: [
			[0.28, 6, 0, 0.94, 1.08],
			[0.52, -9, 0, 1.04, 0.96],
			[0.74, 4],
			[0.88, -1],
		],
	},
	fluttering: {
		ms: 760,
		by: [
			[0.24, 6, -14, 0.7],
			[0.42, -4, 10, 1.08],
			[0.58, 2, -6, 0.84],
			[0.74, -2, 3, 1.06],
			[0.88, 1, 0, 0.94],
		],
	},
	floating: {
		ms: 1_000,
		by: [
			[0.2, -15, -10],
			[0.44, -9, 9],
			[0.66, -4, -7],
			[0.84, -1, 4],
		],
	},
};

const frame = ([offset, y, turned = 0, wide = 1, high = 1]: At): Keyframe => ({
	offset,
	transform: `translateY(${y}px) rotate(${turned}deg) scale(${wide}, ${high})`,
	easing: "ease-in-out",
});

export function Hanging({
	character,
	down,
	look,
}: {
	readonly character: DockCharacter;
	readonly down: boolean;
	/** Where the app shown is from here: -1 left, 1 right. */
	readonly look: number;
}) {
	const figure = useRef<SVGSVGElement>(null);
	const before = useRef(down);
	useLayoutEffect(() => {
		const all = figure.current;
		if (all === null || before.current === down) return;
		before.current = down;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const { ms, by } = COMES[character.comes];
		const moves = down
			? all.animate([frame([0, AWAY]), ...by.map(frame), frame([1, 0])], ms)
			: all.animate([frame([0, 0]), frame([1, AWAY])], GOES_MS);
		return () => moves.cancel();
	}, [character, down]);
	const { dots, eyes } = (down ? character.down : undefined) ?? character;
	const turned: CSSProperties = { transform: `translateX(${down ? 0 : look}px)` };
	return (
		<span className={styles.place}>
			<svg
				aria-hidden="true"
				className={styles.figure}
				data-studio-down={down ? "" : undefined}
				ref={figure}
				viewBox="0 0 16 16"
			>
				{character.cord === undefined ? null : (
					<rect className={styles.h} height={20 + character.cord} width="0.5" x="7.75" y="-20" />
				)}
				{pathsOf(dots).map(([colour, path]) => (
					<path className={styles[colour]} d={path} key={colour} />
				))}
				<g className={styles.eyes} style={turned}>
					<path
						className={`${styles[character.eyesIn ?? "e"]} ${styles.lids}`}
						d={eyes.map(([x, y]) => dot(x, y)).join("")}
						// So that a row of them never blinks as one.
						style={{ animationDelay: `${-(dots.length + eyes.length * 700 + (character.cord ?? 9) * 310)}ms` }}
					/>
				</g>
			</svg>
		</span>
	);
}

/** A hair of room between two dots, as our assistants are drawn. */
const dot = (x: number, y: number) => `M${x + 0.05} ${y + 0.05}h.9v.9h-.9z`;

const made = new Map<string, readonly (readonly [colour: string, path: string])[]>();

/** A drawing as one path for each colour. */
function pathsOf(dots: string) {
	const known = made.get(dots);
	if (known !== undefined) return known;
	const paths = new Map<string, string>();
	for (const [y, row] of dots.trim().split("\n").entries())
		for (const [x, colour] of [...row].entries())
			if (colour !== ".") paths.set(colour, `${paths.get(colour) ?? ""}${dot(x, y)}`);
	made.set(dots, [...paths]);
	return [...paths];
}
