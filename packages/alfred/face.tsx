// The butler, 16 by 16: silver hair, a moustache and a red bow tie. He walks while he works, hops when he has something, and
// is pale with his eyes shut while nothing is on. Decoration: his state is said in words by whoever places him.
import styles from "./face.module.css";

export type Mood = "asleep" | "working" | "wants" | "failed";

const BODY = [
	"................",
	".....hhhhhh.....",
	"....hhhhhhhh....",
	"...hhsssssshh...",
	"...hssssssssh...",
	"...hsessssesh...",
	"...ssssssssss...",
	"...sshhhhhhss...",
	"....ssssssss....",
	"....kkrwwrkk....",
	"...kkkrrrrkkk...",
	"..kkkkrwwrkkkk..",
	"..skkkwwwwkkks..",
	"....kkkkkkkk....",
];
/** The columns his feet stand in, two wide. */
const [LEFT, RIGHT] = [4, 10];

/** Each colour as one path, so that he is six shapes and not a hundred. */
const paths = new Map<string, string>();
for (const [y, row] of BODY.entries())
	for (const [x, colour] of [...row].entries())
		if (colour !== ".") paths.set(colour, `${paths.get(colour) ?? ""}${dot(x, y)}`);

/** A hair of room between two dots, as in a mosaic. */
function dot(x: number, y: number): string {
	return `M${x + 0.05} ${y + 0.05}h.9v.9h-.9z`;
}
const foot = (x: number, long: boolean) => dot(x, 14) + dot(x + 1, 14) + (long ? dot(x, 15) + dot(x + 1, 15) : "");
const STAND = foot(LEFT, true) + foot(RIGHT, true);
const STEPS = [foot(LEFT, true) + foot(RIGHT, false), foot(LEFT, false) + foot(RIGHT, true)] as const;

export function Butler({ mood, size }: { readonly mood: Mood; readonly size: number }) {
	return (
		<svg
			aria-hidden="true"
			className={styles.butler}
			data-alfred-face={mood}
			// Of its own: what it stands in sizes its icons.
			style={{ inlineSize: size, blockSize: size }}
			viewBox="0 0 16 16"
		>
			<g className={styles.all}>
				<g className={styles.figure}>
					{[...paths].map(([colour, d]) => (
						<path className={styles[colour]} d={d} key={colour} />
					))}
				</g>
				{mood === "working" ? (
					<>
						<path className={`${styles.k} ${styles.first}`} d={STEPS[0]} />
						<path className={`${styles.k} ${styles.second}`} d={STEPS[1]} />
					</>
				) : (
					<path className={styles.k} d={STAND} />
				)}
			</g>
		</svg>
	);
}
