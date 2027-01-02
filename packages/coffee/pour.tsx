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

const mmss = (t: number) =>
	`${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;

type State = "ready" | "go" | "pouring" | "over" | "wait" | "draw" | "stopped";
const STATE: Record<State, string> = {
	ready: "Ready",
	go: "Pour now",
	pouring: "Pouring",
	over: "Over",
	wait: "Wait",
	draw: "Drawdown",
	stopped: "Stopped",
};

type Now = {
	state: State;
	/** The one number, and what it counts. */
	big: string;
	unit: string;
	/** What to do, in a line under the column. */
	line: string;
	/** The pour under way (index into the pours), and the mark the water heads for. */
	index: number;
	goal: number;
};

const nameOf = (i: number) => (i === 0 ? "Bloom" : `Pour ${i + 1}`);

/** What to show at `t` with `w` grams in (undefined without a scale) and `flow` g/s. */
function nowOf(pours: readonly Pour[], t: number, w: number | undefined, flow: number): Now {
	let index = 0;
	pours.forEach((pour, i) => {
		if (t >= pour.at) index = i;
	});
	const pour = pours[index] ?? { at: 0, to: 0, flow: 0 };
	const next = pours[index + 1];
	const waiting = (): Now =>
		next === undefined
			? { state: "draw", big: mmss(t), unit: "drawdown", line: "Let it draw down", index, goal: pour.to }
			: {
					state: "wait",
					// The time left until the next pour: Tung, having tried the clock, found the countdown clearer.
					big: mmss(next.at - t),
					unit: `until ${nameOf(index + 1).toLowerCase()}`,
					line: `Next ${nameOf(index + 1)} at ${mmss(next.at)}, to ${next.to} g`,
					index,
					goal: next.to,
				};
	if (w === undefined) {
		// Without a scale: the clock and the plan.
		return next !== undefined && t >= next.at - 10
			? waiting()
			: {
					state: "go",
					big: mmss(t),
					unit: `to ${pour.to} g`,
					line: `${nameOf(index)} to ${pour.to} g`,
					index,
					goal: pour.to,
				};
	}
	const left = pour.to - w;
	if (w > pour.to + 3 && (flow > 1 || t < pour.at + 20))
		return {
			state: "over",
			// The grams poured, counting up, as everywhere while pouring; the overshoot in its unit.
			big: String(Math.round(w)),
			unit: `g · ${Math.round(-left)} over ${pour.to}`,
			line: `${Math.round(-left)} g over · stop pouring`,
			index,
			goal: pour.to,
		};
	if (left > 3 || flow > 1)
		return {
			state: flow > 1 ? "pouring" : "go",
			big: String(Math.round(w)),
			unit: `g of ${pour.to}`,
			line: `${nameOf(index)} to ${pour.to} g`,
			index,
			goal: pour.to,
		};
	return waiting();
}

/**
 * The pour rate against this pour's range, as the readings above it and a bar under them: 0 to 12 g/s, the range shaded
 * and dashed, the flow filling to a needle, amber once it has been out of the range for a second.
 */
function FlowBar({
	flow,
	rate,
	off,
	outside,
	pouring,
}: {
	readonly flow: number;
	readonly rate: number;
	/** Out of the range for a second. */
	readonly off: boolean;
	/** Out of the range now. */
	readonly outside: boolean;
	readonly pouring: boolean;
}) {
	const most = Math.max(12, rate + 4);
	const W = 340;
	const x = (f: number) => 4 + (Math.max(0, Math.min(f, most)) / most) * (W - 8);
	const ticks = [];
	for (let f = 0; f <= most; f += 2) ticks.push(f);
	const verdict = !pouring
		? "not pouring"
		: rate === 0
			? ""
			: off
				? flow > rate
					? "slow down"
					: "a little faster"
				: outside
					? ""
					: "on plan";
	return (
		<span className={styles.pourFlow}>
			<span className={styles.pourTele}>
				<span>
					Flow <b data-off={off}>{`${flow.toFixed(1)} g/s`}</b>
				</span>
				{rate > 0 ? (
					<span>
						Plan <b>{rate}</b>
					</span>
				) : null}
				<span data-verdict={off ? "off" : pouring && rate > 0 && !outside ? "on" : "none"}>{verdict}</span>
			</span>
			<svg
				aria-label={`Flow ${flow.toFixed(1)} g/s${rate > 0 ? `, range ${Math.max(0, rate - BAND)} to ${rate + BAND}` : ""}`}
				className={styles.pourFlowBar}
				role="img"
				viewBox={`0 0 ${W} 30`}
			>
				<rect className={styles.pourFlowTrack} height={8} rx={4} width={W - 8} x={4} y={8} />
				{rate > 0 ? (
					<rect
						className={styles.pourFlowRange}
						height={16}
						rx={3}
						width={x(rate + BAND) - x(rate - BAND)}
						x={x(rate - BAND)}
						y={4}
					/>
				) : null}
				<rect
					className={styles.pourFlowFill}
					data-off={off}
					height={8}
					opacity={pouring ? 1 : 0.35}
					rx={4}
					width={Math.max(0, x(flow) - 4)}
					x={4}
					y={8}
				/>
				<rect className={styles.pourFlowNeedle} height={20} rx={1.5} width={3} x={x(flow) - 1.5} y={2} />
				{ticks.map((f) => (
					<text
						className={styles.chartWord}
						fontSize={8}
						key={f}
						textAnchor="middle"
						x={Math.min(Math.max(x(f), 6), W - 6)}
						y={29}
					>
						{f}
					</text>
				))}
			</svg>
		</span>
	);
}

/**
 * What comes next, large enough to read from the kettle while pouring or waiting: the step, and while pouring the time
 * left until it. Waiting, the big number above already counts down to it.
 */
function NextStep({
	pours,
	index,
	now,
	t,
}: {
	readonly pours: readonly Pour[];
	readonly index: number;
	readonly now: Now;
	readonly t: number;
}) {
	const next = pours[index + 1];
	const [label, step, left] =
		now.state === "ready"
			? ["First", now.line.replace(/^First b/, "B"), ""]
			: now.state === "stopped"
				? ["Stopped", now.line, ""]
				: next === undefined
					? ["Next", "Let it draw down", ""]
					: [
							"Next",
							`${nameOf(index + 1)} to ${next.to} g`,
							now.state === "wait" ? "" : `in ${mmss(next.at - t)}`,
						];
	if (pours.length === 0 && now.state !== "stopped") return null;
	return (
		<span className={styles.pourNext}>
			<span className={styles.pourNextLabel}>{label}</span>
			<span className={styles.pourNextRow}>
				<span className={styles.pourNextStep}>{step}</span>
				{left === "" ? null : <span className={styles.pourNextIn}>{left}</span>}
			</span>
		</span>
	);
}

/**
 * While pouring, a measuring cylinder that fills with the scale, each of the recipe's pours a mark on its side: the water
 * rises to the next mark, past it the overshoot shows amber. Beside it the state, one big number (the grams poured, counting up, or
 * the brew's clock while waiting) and the readings; under it what to do and the flow against this pour's range. The whole is the button.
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
	const live = nowOf(pours, elapsed, grams, flow);
	// This pour's rate; while waiting, the next one's, to be ready for it.
	const rate = pours[live.state === "wait" ? live.index + 1 : live.index]?.flow ?? 0;
	// The flow counts as off once it has been outside the range for a second, so a wobble doesn't flash amber.
	const offSince = useRef<number | undefined>(undefined);
	const outside = running && flow > 1 && rate > 0 && Math.abs(flow - rate) > BAND;
	if (!outside) offSince.current = undefined;
	else if (offSince.current === undefined) offSince.current = elapsed;
	const off = outside && elapsed - (offSince.current ?? elapsed) >= 1;
	const now: Now = running
		? live
		: elapsed === 0
			? {
					...live,
					state: "ready",
					big: "0:00",
					unit: "tap to start",
					line: pours.length > 0 ? `First ${nameOf(0).toLowerCase()} to ${pours[0]?.to ?? 0} g` : "Tap to start",
				}
			: {
					...live,
					state: "stopped",
					big: mmss(elapsed),
					unit: "tap to start again",
					line: grams === undefined ? "Stopped" : `${Math.round(grams)} g in`,
				};
	// A short buzz where the phone can, when the next pour is due.
	const due = useRef(-1);
	useEffect(() => {
		if (!running) {
			due.current = -1;
			return;
		}
		if (live.index > due.current) {
			if (due.current >= 0) navigator.vibrate?.([30, 60, 30]);
			due.current = live.index;
		}
	}, [running, live.index]);
	const last = pours.at(-1)?.to ?? 0;
	const top = Math.ceil(Math.max(last, out, grams ?? 0, 50) / 50) * 50 + 20;
	const H = 380;
	const T = 12;
	const B = H - 12;
	const X = 52;
	const Wd = 64;
	const y = (g: number) => B - (Math.max(0, Math.min(g, top)) / top) * (B - T);
	const planned = pours.findLast((pour) => pour.at <= elapsed)?.to ?? 0;
	const level = grams ?? (running ? planned : 0);
	const heading = now.state === "wait" ? live.index + 1 : live.index;
	const graduations = [];
	for (let g = 0; g <= top; g += 10) graduations.push(g);
	return (
		<button aria-label={running ? "Stop" : "Start"} className={styles.pour} onClick={onPress} type="button">
			<span className={styles.pourSide}>
				<span className={styles.pourState} data-state={now.state}>
					{STATE[now.state]}
				</span>
				<span className={styles.pourBig} data-state={now.state}>
					{now.big}
				</span>
				<span className={styles.pourUnit}>{now.unit}</span>
				<span className={styles.pourReadings}>
					<span>
						time <b>{mmss(elapsed)}</b>
					</span>
					{grams === undefined ? null : (
						<span>
							water <b>{`${grams.toFixed(1)} g`}</b>
						</span>
					)}
					{grams === undefined ? null : (
						<span>
							flow <b>{`${flow.toFixed(1)} g/s`}</b>
						</span>
					)}
					{pours.length === 0 ? null : (
						<span>
							pour <b>{`${live.index + 1}/${pours.length}`}</b>
						</span>
					)}
				</span>
			</span>
			{pours.length === 0 ? null : (
				<svg aria-hidden="true" className={styles.pourColumn} viewBox={`0 0 ${X + Wd + 40} ${H}`}>
					{graduations.map((g) => (
						<g key={g}>
							<line className={styles.pourTick} x1={X} x2={X + (g % 50 === 0 ? 16 : 8)} y1={y(g)} y2={y(g)} />
							{g % 50 === 0 ? (
								<text className={styles.chartWord} fontSize={9} textAnchor="end" x={X - 6} y={y(g) + 3}>
									{g}
								</text>
							) : null}
						</g>
					))}
					{level > 0 ? (
						<>
							<rect
								className={grams === undefined ? styles.pourPlanned : styles.pourWater}
								height={B - y(Math.min(level, now.goal))}
								width={Wd}
								x={X}
								y={y(Math.min(level, now.goal))}
							/>
							<rect
								className={styles.pourSurface}
								height={2}
								width={Wd}
								x={X}
								y={y(Math.min(level, now.goal))}
							/>
						</>
					) : null}
					{grams !== undefined && grams > now.goal + 1 ? (
						<rect className={styles.pourOver} height={y(now.goal) - y(grams)} width={Wd} x={X} y={y(grams)} />
					) : null}
					{pours.map((pour, i) => (
						<g
							data-mark={i < heading ? "done" : i === heading ? "next" : "later"}
							key={pour.at}
							className={styles.pourMarkRow}
						>
							<line className={styles.pourMark} x1={X - 4} x2={X + Wd + 4} y1={y(pour.to)} y2={y(pour.to)} />
							<text className={styles.pourMarkWord} fontSize={10} x={X + Wd + 8} y={y(pour.to) + 4}>
								{pour.to}
							</text>
						</g>
					))}
					<path className={styles.pourGlass} d={`M${X} ${T} V${B} H${X + Wd} V${T}`} />
				</svg>
			)}
			<NextStep pours={pours} index={live.index} now={now} t={elapsed} />
			{running && grams !== undefined ? (
				<FlowBar flow={flow} off={off} outside={outside} pouring={flow > 1} rate={rate} />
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
