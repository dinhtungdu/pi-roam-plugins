// Who looks over the lower edge of a phone's bar (`dock-character.ts`), and stands up once its app is the one shown.
// Decoration: the link it is in says the app.
import type { DockCharacter } from "./dock-character.ts";
import styles from "./peeking.module.css";

export function Peeking({ character }: { readonly character: DockCharacter }) {
	return (
		<svg aria-hidden="true" className={styles.figure} viewBox="0 0 16 16">
			{pathsOf(character.dots).map(([colour, path]) => (
				<path className={styles[colour]} d={path} key={colour} />
			))}
		</svg>
	);
}

const made = new Map<string, readonly (readonly [colour: string, path: string])[]>();

/** A drawing as one path for each colour, a hair of room between two dots, as our assistants are drawn. */
function pathsOf(dots: string) {
	const known = made.get(dots);
	if (known !== undefined) return known;
	const paths = new Map<string, string>();
	for (const [y, row] of dots.trim().split("\n").entries())
		for (const [x, colour] of [...row].entries())
			if (colour !== ".") paths.set(colour, `${paths.get(colour) ?? ""}M${x + 0.05} ${y + 0.05}h.9v.9h-.9z`);
	made.set(dots, [...paths]);
	return [...paths];
}
