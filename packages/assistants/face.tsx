// An assistant as an icon, 16 by 16. He walks while he works (a barista with a tiny cup beside him), hops when he has something, and shuts his eyes while nothing is on.
// Decoration: his state is said in words by whoever places him.
import type { Look } from "./character.ts";
import styles from "./face.module.css";
import { type Dots, dot, dotsOf } from "./props.ts";

export type Mood = "asleep" | "working" | "wants" | "failed";

/** What is drawn of a look, made once: he stands in many places. */
const made = new WeakMap<
	Look,
	{
		readonly dots: Dots;
		readonly head: Dots;
		readonly stand: string;
		readonly steps: readonly [string, string];
	}
>();
/** The rows of his icon that are his head, down to the chin. */
const HEAD_ROWS = 9;

function drawn(look: Look) {
	let one = made.get(look);
	if (one === undefined) {
		const [left, right] = look.feet;
		const foot = (x: number, long: boolean) =>
			dot(x, 14) + dot(x + 1, 14) + (long ? dot(x, 15) + dot(x + 1, 15) : "");
		one = {
			dots: dotsOf(look.small, 0),
			head: dotsOf(
				look.small
					.split("\n")
					.slice(0, HEAD_ROWS + 1)
					.join("\n"),
				0,
			),
			stand: foot(left, true) + foot(right, true),
			steps: [foot(left, true) + foot(right, false), foot(left, false) + foot(right, true)],
		};
		made.set(look, one);
	}
	return one;
}

export function Face({
	look,
	mood,
	size,
	inBar = false,
	head = false,
}: {
	readonly look: Look;
	readonly mood: Mood;
	readonly size: number;
	/** Grey at rest, and in colour only while he works, has something or failed. */
	readonly inBar?: boolean;
	/** His head alone, a little wider than high: no feet, so no walk; he bobs while he works. */
	readonly head?: boolean;
}) {
	const { dots, head: headDots, stand, steps } = drawn(look);
	if (head)
		return (
			<svg
				aria-hidden="true"
				className={styles.face}
				data-assistant-face={mood}
				style={{ inlineSize: (size * 6) / 5, blockSize: size }}
				viewBox="2 -0.5 12 10"
			>
				<g className={styles.all}>
					<g className={styles.figure}>
						{headDots.map(([colour, d]) => (
							<path className={styles[colour]} d={d} key={colour} />
						))}
					</g>
				</g>
			</svg>
		);
	return (
		<svg
			aria-hidden="true"
			className={styles.face}
			data-assistant-face={mood}
			data-in-bar={inBar ? "" : undefined}
			// Of its own: what it stands in sizes its icons.
			style={{ inlineSize: size, blockSize: size }}
			viewBox="0 0 16 16"
		>
			<g className={styles.all}>
				<g className={styles.figure}>
					{dots.map(([colour, d]) => (
						<path className={styles[colour]} d={d} key={colour} />
					))}
				</g>
				{mood === "working" && look.kit === "barista" ? (
					// A tiny cup beside him, steaming, while he makes it.
					<g>
						<path className={styles.w} d={dot(14, 11) + dot(15, 11) + dot(14, 12) + dot(15, 12)} />
						<path className={`${styles.h} ${styles.steam}`} d={dot(14, 9)} />
					</g>
				) : null}
				{mood === "working" ? (
					<>
						<path className={`${styles.k} ${styles.first}`} d={steps[0]} />
						<path className={`${styles.k} ${styles.second}`} d={steps[1]} />
					</>
				) : (
					<path className={styles.k} d={stand} />
				)}
			</g>
		</svg>
	);
}
