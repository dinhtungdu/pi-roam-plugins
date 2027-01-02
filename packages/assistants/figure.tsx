// An assistant at full size, and in his hand how things stand. Free, his tea; at work, a covered tray, which he walks with; with an
// answer, the cover up and a letter on it (a barista's: `Barista` below). At night he dozes in his cap. His eyes go after the pointer.
import { type RefObject, useEffect, useRef, useState } from "react";
import type { Look } from "./character.ts";
import colours from "./face.module.css";
import type { Mood } from "./face.tsx";
import styles from "./figure.module.css";
import {
	ARM,
	COVER,
	CUP,
	type Dots,
	DRIPPER,
	dot,
	dotsOf,
	ESPRESSO,
	HEART,
	KETTLE,
	LETTER,
	POUR,
	SLEEVE,
	SPILL,
	TRAY,
} from "./props.ts";

const PROPS = {
	arm: dotsOf(ARM),
	sleeve: dotsOf(SLEEVE),
	tray: dotsOf(TRAY),
	cover: dotsOf(COVER),
	letter: dotsOf(LETTER),
	cup: dotsOf(CUP),
	espresso: dotsOf(ESPRESSO),
	kettle: dotsOf(KETTLE),
	dripper: dotsOf(DRIPPER),
	heart: dotsOf(HEART),
	spill: dotsOf(SPILL),
};
const pair = (x: number, y: number) => dot(x, y) + dot(x + 1, y);

const made = new WeakMap<Look, { readonly head: Dots; readonly body: Dots; readonly nightcap: Dots }>();

function drawn(look: Look) {
	let one = made.get(look);
	if (one === undefined) {
		one = { head: dotsOf(look.head), body: dotsOf(look.body), nightcap: dotsOf(look.nightcap) };
		made.set(look, one);
	}
	return one;
}

/** The view, in dots: room over his head for the cover as it goes up. */
const [WIDE, HIGH] = [22, 17];

function Drawn({ dots }: { readonly dots: Dots }) {
	return dots.map(([colour, d]) => <path className={colours[colour]} d={d} key={colour} />);
}

/** `scale`: how many pixels a dot takes. */
export function Figure({ look, mood, scale }: { readonly look: Look; readonly mood: Mood; readonly scale: number }) {
	const { head, body, nightcap } = drawn(look);
	const [left, right] = look.feet;
	const svg = useRef<SVGSVGElement>(null);
	const hour = useHour();
	const dozing = (hour < 6 || hour >= 23) && mood === "asleep";
	useEyes(svg, !dozing);
	const does = dozing ? "dozes" : mood === "asleep" ? "tea" : mood;
	return (
		<svg
			aria-hidden="true"
			className={styles.figure}
			data-assistant-does={does}
			ref={svg}
			style={{ inlineSize: WIDE * scale, blockSize: HIGH * scale }}
			viewBox={`0 0 ${WIDE} ${HIGH}`}
		>
			<g className={styles.body}>
				<Drawn dots={body} />
				<Drawn dots={head} />
				<g className={styles.eyes}>
					{look.eyes.map(([x, y]) => (
						<path className={colours.e} d={dot(x, y)} key={x} />
					))}
				</g>
				{dozing ? <Drawn dots={nightcap} /> : null}
				{does === "dozes" ? null : (
					<>
						<Drawn dots={look.kit === "barista" ? PROPS.sleeve : PROPS.arm} />
						{look.kit === "barista" ? (
							<Barista does={does} />
						) : does === "tea" ? (
							<g className={styles.cup}>
								<Drawn dots={PROPS.cup} />
								<path className={`${colours.h} ${styles.steam}`} d={dot(16, 6)} />
								<path className={`${colours.h} ${styles.steam} ${styles.later}`} d={dot(17, 6)} />
							</g>
						) : (
							<g className={styles.tray}>
								<Drawn dots={PROPS.tray} />
								{does === "wants" ? <Drawn dots={PROPS.letter} /> : null}
								<g className={styles.cover}>
									<Drawn dots={PROPS.cover} />
								</g>
							</g>
						)}
					</>
				)}
			</g>
			<path className={colours.k} d={pair(left, 14) + pair(right, 14)} />
			<path className={`${colours.k} ${styles.left}`} d={pair(left, 15)} />
			<path className={`${colours.k} ${styles.right}`} d={pair(right, 15)} />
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

/**
 * A barista's hand: free, an espresso he sips; at work, a kettle pouring over a dripper; with an answer, a cup with a heart over
 * it; failed, the cup on its side in a puddle.
 */
function Barista({ does }: { readonly does: string }) {
	if (does === "working")
		return (
			<>
				<Drawn dots={PROPS.dripper} />
				<g className={styles.kettle}>
					<Drawn dots={PROPS.kettle} />
				</g>
				{POUR.map((d, at) => (
					<path
						className={`${colours.b} ${styles.pour}`}
						d={d}
						key={d}
						style={{ animationDelay: `${at * 120}ms` }}
					/>
				))}
			</>
		);
	return (
		<>
			{does === "failed" ? <Drawn dots={PROPS.spill} /> : null}
			<g className={styles.cup}>
				<Drawn dots={PROPS.espresso} />
				{does === "tea" ? (
					<>
						<path className={`${colours.h} ${styles.steam}`} d={dot(16, 6)} />
						<path className={`${colours.h} ${styles.steam} ${styles.later}`} d={dot(17, 6)} />
					</>
				) : null}
			</g>
			{does === "wants" ? (
				<g className={styles.heart}>
					<Drawn dots={PROPS.heart} />
				</g>
			) : null}
		</>
	);
}

/** The hour it is where the person is. */
function useHour(): number {
	const [hour, setHour] = useState(() => new Date().getHours());
	useEffect(() => {
		const timer = setInterval(() => setHour(new Date().getHours()), 60_000);
		return () => clearInterval(timer);
	}, []);
	return hour;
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
