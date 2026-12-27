// Alfred at full size: the butler, and in his hand how things stand. Free, his tea; at work, a covered tray, which he walks with;
// with an answer, the cover up and a letter on it. At night he dozes in his cap. His eyes go after the pointer.
import { type RefObject, useEffect, useRef } from "react";
import colours from "./face.module.css";
import type { Mood } from "./face.tsx";
import styles from "./figure.module.css";
import { ARM, COAT, COVER, CUP, type Dots, dot, dotsOf, EYES, HEAD, LETTER, NIGHTCAP, TRAY } from "./room-art.ts";

const ART = {
	head: dotsOf(HEAD),
	coat: dotsOf(COAT),
	cap: dotsOf(NIGHTCAP),
	arm: dotsOf(ARM),
	tray: dotsOf(TRAY),
	cover: dotsOf(COVER),
	letter: dotsOf(LETTER),
	cup: dotsOf(CUP),
};
const LEFT = dot(4, 14) + dot(5, 14);
const RIGHT = dot(10, 14) + dot(11, 14);
const LEFT_DOWN = dot(4, 15) + dot(5, 15);
const RIGHT_DOWN = dot(10, 15) + dot(11, 15);
/** The view, in dots: room over his head for the cover as it goes up. */
const [WIDE, HIGH] = [22, 17];

function Drawn({ dots }: { readonly dots: Dots }) {
	return dots.map(([colour, d]) => <path className={colours[colour]} d={d} key={colour} />);
}

/** `scale`: how many pixels a dot takes. */
export function Figure({
	mood,
	night,
	scale,
}: {
	readonly mood: Mood;
	readonly night: boolean;
	readonly scale: number;
}) {
	const svg = useRef<SVGSVGElement>(null);
	const dozing = night && mood === "asleep";
	useEyes(svg, !dozing);
	const does = dozing ? "dozes" : mood === "asleep" ? "tea" : mood;
	return (
		<svg
			aria-hidden="true"
			className={styles.figure}
			data-alfred-does={does}
			ref={svg}
			style={{ inlineSize: WIDE * scale, blockSize: HIGH * scale }}
			viewBox={`0 0 ${WIDE} ${HIGH}`}
		>
			<g className={styles.body}>
				<Drawn dots={ART.coat} />
				<Drawn dots={ART.head} />
				<g className={styles.eyes}>
					{EYES.map(([x, y]) => (
						<path className={colours.e} d={dot(x, y)} key={x} />
					))}
				</g>
				{dozing ? <Drawn dots={ART.cap} /> : null}
				{does === "dozes" ? null : (
					<>
						<Drawn dots={ART.arm} />
						{does === "tea" ? (
							<g className={styles.cup}>
								<Drawn dots={ART.cup} />
								<path className={`${colours.h} ${styles.steam}`} d={dot(16, 6)} />
								<path className={`${colours.h} ${styles.steam} ${styles.later}`} d={dot(17, 6)} />
							</g>
						) : (
							<g className={styles.tray}>
								<Drawn dots={ART.tray} />
								{does === "wants" ? <Drawn dots={ART.letter} /> : null}
								<g className={styles.cover}>
									<Drawn dots={ART.cover} />
								</g>
							</g>
						)}
					</>
				)}
			</g>
			<path className={colours.k} d={LEFT + RIGHT} />
			<path className={`${colours.k} ${styles.left}`} d={LEFT_DOWN} />
			<path className={`${colours.k} ${styles.right}`} d={RIGHT_DOWN} />
			{dozing ? (
				<g className={styles.sleep}>
					{/* A z of dots, and a smaller one after it. */}
					<path d={dot(17, 3) + dot(18, 3) + dot(19, 3) + dot(18, 4) + dot(17, 5) + dot(18, 5) + dot(19, 5)} />
					<path d={dot(20, 0) + dot(21, 0) + dot(20, 1) + dot(21, 1)} />
				</g>
			) : null}
		</svg>
	);
}

/** Has his eyes go to the side the pointer is at, by a dot at most; back to the middle once it rests. */
function useEyes(svg: RefObject<SVGSVGElement | null>, awake: boolean): void {
	useEffect(() => {
		const at = svg.current;
		if (at === null || !awake || !matchMedia("(hover: hover)").matches) return;
		let rest: ReturnType<typeof setTimeout> | undefined;
		let frame = 0;
		const look = (x: number, y: number) => {
			at.style.setProperty("--eye-x", `${x}px`);
			at.style.setProperty("--eye-y", `${y}px`);
		};
		const follow = (event: PointerEvent) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const box = at.getBoundingClientRect();
				const [dx, dy] = [event.clientX - box.left - box.width * 0.36, event.clientY - box.top - box.height * 0.35];
				const step = (by: number) => (Math.abs(by) < 24 ? 0 : Math.sign(by));
				look(step(dx), step(dy) * 0.5);
			});
			clearTimeout(rest);
			rest = setTimeout(() => look(0, 0), 2_500);
		};
		addEventListener("pointermove", follow, { passive: true });
		return () => {
			removeEventListener("pointermove", follow);
			cancelAnimationFrame(frame);
			clearTimeout(rest);
		};
	}, [svg, awake]);
}
