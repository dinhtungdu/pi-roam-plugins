// Voice mode where the microphone was, while it is on: five bars that stay where they are, each as tall as how loud it is
// now times a share of its own drawn anew each step, so they differ as speech does without going along; a dot each while
// nothing is heard or said. A press ends it; while an answer is read, the
// first press ends only the reading.
import { IconButton } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import { messages } from "../messages.ts";
import type { Voice } from "./use-voice.ts";
import styles from "./voice.module.css";

/** Its five lines from the middle outwards: where, how long at rest and how much a sound adds, of 24. */
const LINES = [
	{ x: 4, rest: 3, more: 4 },
	{ x: 8, rest: 7, more: 6 },
	{ x: 12, rest: 11, more: 8 },
	{ x: 16, rest: 6, more: 7 },
	{ x: 20, rest: 3, more: 4 },
] as const;
/** The tallest a bar grows, of 24. */
const TALL = 18;
/** A new height so often, as dictation's row takes a bar (`wave.tsx`). */
const EVERY_MS = 70;
/** The least share of the sound a bar shows: none is far below the others. */
const LEAST = 0.35;

const ends = (high: number) => ({ y1: 12 - high / 2, y2: 12 + high / 2 });

export function WaveIcon() {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="1.25em"
			stroke="currentColor"
			strokeLinecap="round"
			strokeWidth="1.35"
			viewBox="0 0 24 24"
			width="1.25em"
		>
			{LINES.map(({ x, rest, more }) => (
				<line key={x} x1={x} x2={x} {...ends(rest + more / 2)} />
			))}
		</svg>
	);
}

export function WaveButton({ voice: { engine, end } }: { readonly voice: Voice }) {
	const { t } = useMessages(messages);
	const lines = useRef<SVGSVGElement>(null);
	/** The finger whose hold began voice mode is lifted over this: that is no press. */
	const mine = useRef(false);
	const { phase, reading, audioBlocked } = engine;
	useEffect(() => {
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let last = 0;
		let frame = requestAnimationFrame(function draw(at) {
			frame = requestAnimationFrame(draw);
			if (at - last < EVERY_MS) return;
			last = at;
			const sounds = ["listening", "hearing", "speaking"].includes(engine.phase);
			// A room's own hiss moves nothing.
			const level = sounds ? Math.min(1, Math.max(0, engine.level - 0.04) * 1.6) : 0;
			for (const line of lines.current?.children ?? []) {
				const { y1, y2 } = ends(level * TALL * (LEAST + Math.random() * (1 - LEAST)));
				line.setAttribute("y1", y1.toFixed(2));
				line.setAttribute("y2", y2.toFixed(2));
			}
		});
		return () => cancelAnimationFrame(frame);
	}, [engine]);
	const does = reading ? t("voiceQuiet") : t("voiceEnd");
	const label = `${t(phase === "off" || phase === "error" ? "connecting" : phase)}. ${does}`;
	return (
		<IconButton
			aria-label={label}
			className={styles.wave}
			data-studio-rests=""
			data-tung-voice={phase}
			density="default"
			hierarchy="tertiary"
			onPointerDown={() => {
				mine.current = true;
			}}
			onClick={({ detail }) => {
				if (detail > 0 && !mine.current) return;
				if (audioBlocked) engine.unblock();
				else if (reading) engine.interrupt();
				else end();
			}}
			title={label}
		>
			<svg
				aria-hidden="true"
				fill="none"
				ref={lines}
				stroke="currentColor"
				strokeLinecap="round"
				strokeWidth="2"
				viewBox="0 0 24 24"
			>
				{LINES.map(({ x }) => (
					<line key={x} x1={x} x2={x} {...ends(0)} />
				))}
			</svg>
		</IconButton>
	);
}
