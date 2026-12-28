// Voice mode where the microphone was, while it is on: a waveform that moves with what is heard or said, and only then. A
// press ends it; while an answer is read, the first press ends only the reading.
import { IconButton } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import { messages } from "../messages.ts";
import type { Voice } from "./use-voice.ts";
import styles from "./voice.module.css";

/** Its five lines from the middle outwards: where, how long at rest and how much a sound adds, of 24. */
const LINES = [
	{ x: 4, rest: 2, more: 5 },
	{ x: 8, rest: 5, more: 8 },
	{ x: 12, rest: 3, more: 12 },
	{ x: 16, rest: 5, more: 9 },
	{ x: 20, rest: 2, more: 5 },
] as const;
/** The sign itself, where nothing is heard: voice mode's in the settings and under a held finger. */
const SIGN = [4, 11, 17, 9, 4] as const;
/** How quickly a line follows the sound, of 1 a frame: up at once, down slowly. */
const [UP, DOWN] = [0.35, 0.12];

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
			{LINES.map(({ x }, n) => (
				<line key={x} x1={x} x2={x} {...ends(SIGN[n] ?? 0)} />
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
		let heard = 0;
		let frame = requestAnimationFrame(function draw() {
			frame = requestAnimationFrame(draw);
			const sounds = ["listening", "hearing", "speaking"].includes(engine.phase);
			// A room's own hiss moves nothing.
			const level = sounds ? Math.min(1, Math.max(0, engine.level - 0.04) * 1.6) : 0;
			heard += (level - heard) * (level > heard ? UP : DOWN);
			for (const [n, line] of [...(lines.current?.children ?? [])].entries()) {
				const { rest, more } = LINES[n] as (typeof LINES)[number];
				const { y1, y2 } = ends(rest + more * heard);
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
				strokeWidth="1.35"
				viewBox="0 0 24 24"
			>
				{LINES.map(({ x, rest }) => (
					<line key={x} x1={x} x2={x} {...ends(rest)} />
				))}
			</svg>
		</IconButton>
	);
}
