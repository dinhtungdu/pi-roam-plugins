// A pour over at the scale: the recipe's pours, the water rising to the next one's mark while it is poured (calm, one
// number to read from the kettle, the flow only when it is off), the pour recorded as [seconds, grams] points, and the
// recorded pour afterwards on a dial: time once round, grams outward, with the bag's earlier cups faint under it.
import { useEffect, useRef, useState } from "react";
import styles from "./coffee.module.css";

export type Pour = {
	at: number;
	to: number /** g/s the line asks for ("0:45 100g 6g/s"), 0 when it says none. */;
	flow: number;
};

/** The recipe's pours as times and totals: "0:45 60g" lines, each a pour's grams, or totals when they only grow to the water. */
export function poursOf(steps: string, out: number): Pour[] {
	const found = steps
		.split("\n")
		.map((line) => ({ line, match: /^\s*(\d+):(\d{2})\D+?(\d+(?:\.\d+)?)\s*g(?!\s*\/)/i.exec(line) }))
		.filter((each) => each.match !== null)
		.map(({ line, match }) => ({
			at: Number(match?.[1]) * 60 + Number(match?.[2]),
			grams: Number(match?.[3]),
			flow: Number(/(\d+(?:\.\d+)?)\s*g\s*\/\s*s/i.exec(line)?.[1] ?? 0),
		}));
	const sum = found.reduce((total, each) => total + each.grams, 0);
	const totals =
		out > 0 &&
		Math.abs(sum - out) > out * 0.1 &&
		found.every((each, i) => i === 0 || each.grams > (found[i - 1]?.grams ?? 0));
	let total = 0;
	return found.map((each) => {
		total = totals ? each.grams : total + each.grams;
		return { at: each.at, to: total, flow: each.flow };
	});
}

/** A recorded pour over: [seconds, grams] points. */
export type Points = readonly (readonly number[])[];

export function pointsOf(trace: string): Points {
	try {
		const points = JSON.parse(trace) as number[][];
		return Array.isArray(points) ? points.filter((p) => Array.isArray(p) && p.length >= 2) : [];
	} catch {
		return [];
	}
}

/**
 * The pour rate now, g/s: the slope of a straight line through the last second of readings, so the scale's 0.1 g jitter
 * doesn't jump it. It trails the pour by about half a second.
 */
export function flowOf(points: Points): number {
	const last = points.at(-1);
	if (last === undefined) return 0;
	const recent = points.filter((p) => (p[0] ?? 0) >= (last[0] ?? 0) - 1);
	if (recent.length < 3) return 0;
	let t = 0;
	let w = 0;
	let tt = 0;
	let tw = 0;
	for (const p of recent) {
		t += p[0] ?? 0;
		w += p[1] ?? 0;
		tt += (p[0] ?? 0) ** 2;
		tw += (p[0] ?? 0) * (p[1] ?? 0);
	}
	const n = recent.length;
	const d = n * tt - t * t;
	return d < 1e-9 ? 0 : Math.max(0, (n * tw - t * w) / d);
}

/** Records the scale's grams while `running`, a point each tenth of a second the clock or the grams move; cleared as it starts. */
export function useRecorder(running: boolean, elapsed: number, grams?: number): { points: Points } {
	const [points, setPoints] = useState<number[][]>([]);
	const was = useRef(false);
	useEffect(() => {
		if (running && !was.current) setPoints([]);
		was.current = running;
	}, [running]);
	useEffect(() => {
		if (!running || grams === undefined) return;
		const at = Math.round(elapsed * 10) / 10;
		setPoints((all) => ((all.at(-1)?.[0] ?? -1) >= at ? all : [...all, [at, Math.round(grams * 10) / 10]]));
	}, [running, grams, elapsed]);
	return { points };
}

/** Keeps the screen on while a pour runs, where the browser can. */
export function useAwake(on: boolean) {
	useEffect(() => {
		if (!on || !("wakeLock" in navigator)) return;
		let lock: { release: () => Promise<void> } | undefined;
		let gone = false;
		void navigator.wakeLock
			.request("screen")
			.then((got) => {
				if (gone) void got.release();
				else lock = got;
			})
			.catch(() => undefined);
		return () => {
			gone = true;
			void lock?.release();
		};
	}, [on]);
}

/** How far off the line's rate a pour may run, g/s, either way: the range the flow bar shades. */
const BAND = 1;

/**
 * The pour rate as a bar, 0 to 12 g/s, with this pour's range shaded and a needle at the flow now: a glance says whether
 * to ease off or pour on. Amber only when the flow is out of the range.
 */
function FlowBar({
	flow,
	rate,
	off,
	pouring,
}: {
	readonly flow: number;
	readonly rate: number;
	readonly off: boolean;
	readonly pouring: boolean;
}) {
	const most = Math.max(12, rate + 4);
	const W = 320;
	const x = (f: number) => 4 + (Math.max(0, Math.min(f, most)) / most) * (W - 8);
	const ticks = [];
	for (let f = 0; f <= most; f += 2) ticks.push(f);
	return (
		<span className={styles.pourFlow}>
			<span className={styles.pourFlowWords}>
				<span data-off={off}>{`${flow.toFixed(1)} g/s`}</span>
				<span>{rate > 0 ? `${Math.max(0, rate - BAND)}–${rate + BAND} g/s` : ""}</span>
			</span>
			<svg
				aria-label={`Flow ${flow.toFixed(1)} g/s${rate > 0 ? `, range ${Math.max(0, rate - BAND)} to ${rate + BAND}` : ""}`}
				className={styles.pourFlowBar}
				role="img"
				viewBox={`0 0 ${W} 40`}
			>
				<rect className={styles.pourFlowTrack} height={12} rx={6} width={W - 8} x={4} y={10} />
				{rate > 0 ? (
					<rect
						className={styles.pourFlowRange}
						height={24}
						rx={4}
						width={x(rate + BAND) - x(rate - BAND)}
						x={x(rate - BAND)}
						y={4}
					/>
				) : null}
				<rect
					className={styles.pourFlowFill}
					data-off={off}
					height={12}
					opacity={pouring ? 1 : 0.35}
					rx={6}
					width={Math.max(0, x(flow) - 4)}
					x={4}
					y={10}
				/>
				<rect className={styles.pourFlowNeedle} height={28} rx={2} width={4} x={x(flow) - 2} y={2} />
				{ticks.map((f) => (
					<text
						className={styles.chartWord}
						fontSize={9}
						key={f}
						textAnchor="middle"
						x={Math.min(Math.max(x(f), 6), W - 6)}
						y={39}
					>
						{f}
					</text>
				))}
			</svg>
		</span>
	);
}

const mmss = (t: number) =>
	`${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;

type Now = {
	/** The instruction, one line. */
	line: string;
	/** The one number, and what it counts. */
	big: string;
	unit: string;
	/** The mark the water heads for, and the one before it. */
	goal: number;
	base: number;
	over: boolean;
	/** "Slower", "Faster" or "". */
	cue: string;
	index: number;
};

/** What to show at `t` with `w` grams in (undefined without a scale) and `flow` g/s. */
function nowOf(pours: readonly Pour[], t: number, w: number | undefined, flow: number, offFor: number): Now {
	let index = 0;
	pours.forEach((pour, i) => {
		if (t >= pour.at) index = i;
	});
	const pour = pours[index] ?? { at: 0, to: 0, flow: 0 };
	const next = pours[index + 1];
	const base = index > 0 ? (pours[index - 1]?.to ?? 0) : 0;
	const name = (i: number) => (i === 0 ? "Bloom" : `Pour ${i + 1}`);
	const cue = offFor >= 1 && pour.flow > 0 ? (flow > pour.flow ? "Slower" : "Faster") : "";
	if (w === undefined) {
		// Without a scale: the clock and the plan.
		return next === undefined || t < next.at - 10
			? {
					line: `${name(index)} to ${pour.to} g`,
					big: mmss(t),
					unit: next === undefined ? "then let it draw down" : `next at ${mmss(next.at)}`,
					goal: pour.to,
					base,
					over: false,
					cue: "",
					index,
				}
			: {
					line: `${name(index + 1)} to ${next.to} g`,
					big: mmss(next.at - t),
					unit: "until you pour",
					goal: next.to,
					base: pour.to,
					over: false,
					cue: "",
					index,
				};
	}
	const left = pour.to - w;
	if (w > pour.to + 3 && (flow > 1 || t < pour.at + 20))
		return {
			line: "Stop",
			big: `+${Math.round(-left)}`,
			unit: "g over",
			goal: pour.to,
			base,
			over: true,
			cue: "",
			index,
		};
	if (left > 3 || flow > 1)
		return {
			line: `${name(index)} to ${pour.to} g`,
			big: String(Math.max(0, Math.round(left))),
			unit: "g to go",
			goal: pour.to,
			base,
			over: false,
			cue,
			index,
		};
	if (next !== undefined)
		return {
			line: `${name(index + 1)} to ${next.to} g`,
			big: mmss(next.at - t),
			unit: "until you pour",
			goal: next.to,
			base: pour.to,
			over: false,
			cue: "",
			index,
		};
	return {
		line: "Let it draw down",
		big: mmss(t),
		unit: `${Math.round(w)} g in`,
		goal: pour.to,
		base,
		over: false,
		cue: "",
		index,
	};
}

/**
 * While pouring: one line saying what to do, one number big enough to read from the kettle, and the water rising in a
 * column to the one mark it heads for. The flow speaks only after a second off the line's rate. The whole is the button.
 */
export function PourCylinder({
	steps,
	out,
	elapsed,
	running,
	grams,
	points,
	onPress,
}: {
	readonly steps: string;
	readonly out: number;
	readonly elapsed: number;
	readonly running: boolean;
	readonly grams?: number;
	readonly points: Points;
	readonly onPress: () => void;
}) {
	const pours = poursOf(steps, out);
	const flow = flowOf(points);
	// How long the flow has been outside the line's range (its rate, give or take BAND), while pouring.
	const offSince = useRef<number | undefined>(undefined);
	const rate = pours.findLast((pour) => pour.at <= elapsed)?.flow ?? 0;
	const off = running && flow > 1 && rate > 0 && Math.abs(flow - rate) > BAND;
	if (!off) offSince.current = undefined;
	else if (offSince.current === undefined) offSince.current = elapsed;
	const now = nowOf(pours, elapsed, grams, flow, off ? elapsed - (offSince.current ?? elapsed) : 0);
	// A short buzz where the phone can, when the next pour is due.
	const due = useRef(-1);
	useEffect(() => {
		if (!running) {
			due.current = -1;
			return;
		}
		if (now.index > due.current) {
			if (due.current >= 0) navigator.vibrate?.([30, 60, 30]);
			due.current = now.index;
		}
	}, [running, now.index]);
	const ready = !running && elapsed === 0;
	const top = Math.max(now.goal + 20, grams ?? 0, 1);
	const H = 300;
	const y = (g: number) => H - 6 - (Math.min(g, top) / top) * (H - 18);
	const planned = (() => {
		const pour = pours.findLast((each) => each.at <= elapsed);
		return pour === undefined ? 0 : pour.to;
	})();
	const level = grams ?? planned;
	return (
		<button aria-label={running ? "Stop" : "Start"} className={styles.pour} onClick={onPress} type="button">
			<span className={styles.pourWords}>
				{ready ? (
					<>
						<span className={styles.pourLine}>
							{pours.length > 0 ? `Bloom to ${pours[0]?.to ?? 0} g` : "Pour over"}
						</span>
						<span className={styles.pourBig}>0:00</span>
						<span className={styles.pourUnit}>Tap to start</span>
					</>
				) : !running ? (
					<>
						<span className={styles.pourLine}>
							{grams === undefined ? "Stopped" : `${Math.round(grams)} g in`}
						</span>
						<span className={styles.pourBig}>{mmss(elapsed)}</span>
						<span className={styles.pourUnit}>Tap to start again</span>
					</>
				) : pours.length === 0 ? (
					<>
						<span className={styles.pourLine}>
							{grams === undefined ? "Pouring" : `${Math.round(grams)} g in`}
						</span>
						<span className={styles.pourBig}>{mmss(elapsed)}</span>
						<span className={styles.pourUnit}>Tap to stop</span>
					</>
				) : (
					<>
						<span className={styles.pourLine} data-over={now.over}>
							{now.line}
						</span>
						<span className={styles.pourBig} data-over={now.over}>
							{now.big}
						</span>
						<span className={styles.pourUnit}>{now.unit}</span>
						<span className={styles.pourCue}>{now.cue}</span>
					</>
				)}
			</span>
			{pours.length === 0 ? null : (
				<svg aria-hidden="true" className={styles.pourColumn} viewBox={`0 0 64 ${H}`}>
					<rect className={styles.pourGlass} height={H - 12} rx={10} width={44} x={10} y={6} />
					{level > 0 ? (
						<rect
							className={grams === undefined ? styles.pourPlanned : styles.pourWater}
							height={H - 6 - y(Math.min(level, now.goal))}
							rx={10}
							width={44}
							x={10}
							y={y(Math.min(level, now.goal))}
						/>
					) : null}
					{grams !== undefined && grams > now.goal + 1 ? (
						<rect className={styles.pourOver} height={y(now.goal) - y(grams)} width={44} x={10} y={y(grams)} />
					) : null}
					<line className={styles.pourMark} x1={2} x2={62} y1={y(now.goal)} y2={y(now.goal)} />
				</svg>
			)}
			{running && grams !== undefined ? <FlowBar flow={flow} off={off} pouring={flow > 1} rate={rate} /> : null}
			{running || elapsed > 0 ? (
				<span className={styles.pourFoot}>
					{[
						mmss(elapsed),
						grams === undefined ? "" : `${grams.toFixed(1)} g`,
						// The flow is the bar's, above.
						pours.length > 0 ? `${now.index + 1}/${pours.length}` : "",
					]
						.filter(Boolean)
						.join(" · ")}
				</span>
			) : null}
		</button>
	);
}

/**
 * A recorded pour on a dial: time runs once round from the top, grams reach outward. The recipe is a dashed spiral of
 * steps, this cup solid, the bag's earlier cups faint under it, so a cup with the same shape as the last ones shows as one.
 */
export function PourDial({
	points,
	steps,
	out,
	earlier,
}: {
	readonly points: Points;
	readonly steps: string;
	readonly out: number;
	readonly earlier: readonly Points[];
}) {
	if (points.length < 2) return null;
	const pours = poursOf(steps, out);
	const last = points.at(-1) ?? [0, 0];
	const end = Math.max(60, (last[0] ?? 0) + 10, (pours.at(-1)?.at ?? 0) + 45);
	const most = Math.max(out, pours.at(-1)?.to ?? 0, ...points.map((p) => p[1] ?? 0), 50) * 1.04;
	const c = 150;
	const inner = 40;
	const outer = 124;
	const at = (t: number, g: number) => {
		const angle = (Math.min(t, end) / end) * 2 * Math.PI - Math.PI / 2;
		const r = inner + (Math.max(0, Math.min(g, most)) / most) * (outer - inner);
		return `${(c + r * Math.cos(angle)).toFixed(1)} ${(c + r * Math.sin(angle)).toFixed(1)}`;
	};
	const path = (each: Points) => each.map((p, i) => `${i === 0 ? "M" : "L"}${at(p[0] ?? 0, p[1] ?? 0)}`).join(" ");
	let plan = "";
	if (pours.length > 0) {
		for (let t = 0; t <= end; t += 1) {
			const level = pours.findLast((pour) => pour.at <= t)?.to ?? 0;
			plan += `${t === 0 ? "M" : "L"}${at(t, level)} `;
		}
	}
	const rings = [];
	for (let g = 50; g < most; g += 50) rings.push(g);
	const ticks = [];
	for (let t = 0; t < end - 10; t += 30) ticks.push(t);
	return (
		<figure className={styles.trace}>
			<div className={styles.instrument}>
				<svg
					aria-label={`${Math.round(last[1] ?? 0)} grams in ${mmss(last[0] ?? 0)}`}
					className={styles.chart}
					role="img"
					viewBox="0 0 300 300"
				>
					{rings.map((g) => (
						<circle className={styles.pourRing} cx={c} cy={c} key={g} r={inner + (g / most) * (outer - inner)} />
					))}
					{ticks.map((t) => {
						const [x, yy] = at(t, most * 1.16).split(" ");
						return (
							<g key={t}>
								<path className={styles.pourSpoke} d={`M${at(t, 0)} L${at(t, most)}`} />
								<text className={styles.chartWord} fontSize={9} textAnchor="middle" x={x} y={Number(yy) + 3}>
									{mmss(t)}
								</text>
							</g>
						);
					})}
					{plan === "" ? null : <path className={styles.chartTarget} d={plan} fill="none" />}
					{earlier.map((each, i) => (
						<path
							className={styles.pourEarlier}
							d={path(each)}
							// The older, the fainter.
							key={`${i}-${each.length}`}
							opacity={0.5 - i * 0.2}
						/>
					))}
					<path className={styles.chartPressure} d={path(points)} />
					<text className={styles.pourCentre} fontSize={22} textAnchor="middle" x={c} y={c + 4}>
						{mmss(last[0] ?? 0)}
					</text>
					<text className={styles.chartWord} fontSize={10} textAnchor="middle" x={c} y={c + 20}>
						{`${Math.round(last[1] ?? 0)} g`}
					</text>
				</svg>
			</div>
			<figcaption className={styles.quietLine}>
				{`Once round is ${mmss(end)}, each ring 50 g. Dashed the recipe${earlier.length > 0 ? ", faint the bag's last cups" : ""}.`}
			</figcaption>
		</figure>
	);
}
