// Brewing and tasting, one hand at the machine. Brew: a shot timer against its target window, or the pour coach stepping
// through the recipe's pours; the numbers are the next brew's already, and the timer fills in the time. Taste: one tap on
// the compass, with the bean's earlier cups under it; stars and a note if wanted. Saving opens the cup and its next change.
import { Button, Heading, Input } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import { seconds } from "./advice.ts";
import styles from "./coffee.module.css";
import { AskCompanion } from "./companion.tsx";
import { Compass, wordsOf } from "./compass.tsx";
import type { BrewChange } from "./contract.ts";
import { LiveShot, litaNear, machineRecipe, ScaleLine, scaleWeight } from "./lita.tsx";
import { machineOf } from "./machine.ts";
import {
	Back,
	beanName,
	Chip,
	Chips,
	type Draft,
	draftOfBrew,
	type Go,
	type Held,
	METHOD,
	Num,
	numberOf,
	numberText,
	ratioOf,
	Stars,
	secondsOf,
	withRecipe,
} from "./parts.tsx";
import { bagFlavors, flavorsOf, Wheel } from "./wheel.tsx";

/** Whether a shot's trace ends with grams from a scale. */
function weighedOut(trace: string): boolean {
	try {
		const points = JSON.parse(trace) as number[][];
		return (points.at(-1)?.[4] ?? -1) >= 0;
	} catch {
		return false;
	}
}

/** How near the middle a cup is for the wheel to open: a cup far off needs a direction, not flavours. */
const NEAR = 0.45;

/** A stopwatch: started, stopped, and how far it is, a tenth at a time while it runs. */
function useWatch() {
	const [start, setStart] = useState<number>();
	const [now, setNow] = useState(0);
	useEffect(() => {
		if (start === undefined) return;
		const timer = setInterval(() => setNow((performance.now() - start) / 1000), 100);
		return () => clearInterval(timer);
	}, [start]);
	return {
		running: start !== undefined,
		elapsed: now,
		start: () => {
			setNow(0);
			setStart(performance.now());
			navigator.vibrate?.(10);
		},
		stop: () => {
			const took = start === undefined ? now : (performance.now() - start) / 1000;
			setStart(undefined);
			setNow(took);
			navigator.vibrate?.(10);
			return took;
		},
	};
}

export function BrewFlow({
	held,
	start,
	go,
	back,
}: {
	readonly held: Held;
	readonly start: Draft;
	readonly go: Go;
	readonly back: () => void;
}) {
	const [draft, setDraft] = useState(start);
	const watch = useWatch();
	const bean = held.data.beans.find((each) => each.id === draft.bean);
	const espresso = draft.method === "espresso";
	// With the Lita in reach the machine times the shot and draws it live; its brew arrives a few seconds after the shot.
	const near = espresso && litaNear(held);
	// With the Lita in reach, the recipes offered are what it can run (its keys' profiles), and the one that runs is chosen.
	const recipes = held.data.recipes.filter(
		(each) => each.method === draft.method && (!near || machineOf(each.machine) !== undefined),
	);
	const recipe = near ? machineRecipe(held, draft.recipe) : recipes.find((each) => each.id === draft.recipe);
	const set = (field: keyof Draft) => (value: string) => setDraft({ ...draft, [field]: value });
	const [opened] = useState(Date.now());
	// The shot this screen watched, also one already running when it opened; its brew is the one whose start matches.
	const [watched, setWatched] = useState(0);
	const lita = held.data.lita;
	useEffect(() => {
		if (near && lita.active && lita.started > 0) setWatched(lita.started);
	}, [near, lita.active, lita.started]);
	const fromLita = near
		? held.data.brews.find(
				(brew) =>
					brew.source === "lita" &&
					((watched > 0 && Math.abs(brew.at - watched) < 3000) || brew.at >= opened - 5000),
			)
		: undefined;
	const waiting = near && fromLita === undefined && lita.last !== "" && (watched > 0 || lita.started >= opened - 5000);
	// Lita Bridge stays connected while a Brew screen is open: to the Lita, and to the scale on its own.
	const keeper = useAction(held.plain);
	useEffect(() => {
		const keep = () => void keeper.overlap((ctx) => held.plain.hold({}, ctx));
		keep();
		const every = setInterval(keep, 10_000);
		return () => clearInterval(every);
	}, [held, keeper]);
	const grams = scaleWeight(held);
	// Without the Lita, the timer tares the scale as it starts and takes the yield (or the water) from it as it stops.
	const press = () => {
		if (watch.running) {
			const time = String(Math.round(watch.stop() * 10) / 10);
			setDraft({ ...draft, time, ...(grams === undefined ? {} : { out: String(Math.round(grams * 10) / 10) }) });
		} else {
			if (grams !== undefined) void keeper.overlap((ctx) => held.plain.tare({}, ctx));
			watch.start();
		}
	};
	const shown = watch.running || watch.elapsed > 0 ? watch.elapsed : secondsOf(draft.time);
	const taste = () => {
		if (fromLita !== undefined) {
			// The machine's brew, with the numbers set here: tasting it saves over it, keeping its trace.
			const logged = draftOfBrew(fromLita);
			return go({
				kind: "taste",
				draft: {
					...logged,
					bean: draft.bean,
					recipe: recipe?.id ?? (draft.recipe || logged.recipe),
					dose: draft.dose,
					// What the scale weighed wins over what was typed.
					out: weighedOut(fromLita.trace) ? logged.out : draft.out,
					grind: draft.grind,
					temp: draft.temp || numberText(fromLita.temp),
				},
			});
		}
		const time = watch.running ? String(Math.round(watch.stop() * 10) / 10) : draft.time;
		const out = watch.running && grams !== undefined ? String(Math.round(grams * 10) / 10) : draft.out;
		go({ kind: "taste", draft: { ...draft, time, out } });
	};
	return (
		<div className={styles.flow}>
			<div className={styles.flowHead}>
				<Back label="Cancel" onPress={back} />
				<span className={styles.quiet}>{METHOD[draft.method]}</span>
			</div>
			<p className={styles.flowBean}>
				<strong>{beanName(bean)}</strong>
				{recipe === undefined ? null : <span>{` · ${recipe.name || "Untitled"}`}</span>}
			</p>
			{recipes.length > 1 ? (
				<Chips>
					{recipes.map((each) => (
						<Chip
							key={each.id}
							on={recipe?.id === each.id}
							onPress={() => setDraft(withRecipe(draft, each))}
							text={each.name || "Untitled"}
						/>
					))}
				</Chips>
			) : null}
			{!near && grams !== undefined ? <ScaleLine grams={grams} held={held} /> : null}
			{near ? (
				<LiveShot held={held} recipe={recipe?.id ?? ""} />
			) : espresso ? (
				<ShotDial elapsed={shown} onPress={press} running={watch.running} target={recipe?.time ?? 0} />
			) : (
				<PourCoach
					elapsed={shown}
					grams={grams}
					onPress={press}
					out={numberOf(draft.out)}
					running={watch.running}
					steps={draft.steps}
				/>
			)}
			<div className={styles.tiles}>
				<Num label="dose g" onChange={set("dose")} value={draft.dose} />
				<Num label={espresso ? "yield g" : "water g"} onChange={set("out")} value={draft.out} />
				<Num label="grind" onChange={set("grind")} text value={draft.grind} />
				<Num label="°C" onChange={set("temp")} value={draft.temp} />
				<Num label="time" onChange={set("time")} value={draft.time} />
				<Num label="ratio" value={ratioOf({ dose: numberOf(draft.dose), out: numberOf(draft.out) }) ?? ""} />
			</div>
			<div className={styles.flowFoot}>
				<Button
					className={styles.wide}
					disabled={waiting || (near && lita.active)}
					hierarchy={near && fromLita === undefined ? "secondary" : "primary"}
					onClick={taste}
				>
					{near && lita.active
						? "Pulling…"
						: waiting
							? "Saving the shot…"
							: watch.running
								? "Stop and taste"
								: "Taste"}
				</Button>
			</div>
			<AskCompanion
				context={`the Brew screen, ${METHOD[draft.method]} of ${beanName(bean)}${recipe === undefined ? "" : `, recipe ${recipe.name || "Untitled"}`}: ${[draft.dose && `${draft.dose} g in`, draft.out && `${draft.out} g out`, draft.grind && `grind ${draft.grind}`, draft.temp && `${draft.temp} °C`, draft.time && `${draft.time} s`].filter(Boolean).join(", ") || "no numbers yet"}.`}
				held={held}
			/>
		</div>
	);
}

/** The shot's time as an arc filling toward its target window; the whole dial is the button. */
function ShotDial({
	elapsed,
	running,
	target,
	onPress,
}: {
	readonly elapsed: number;
	readonly running: boolean;
	readonly target: number;
	readonly onPress: () => void;
}) {
	const low = target > 0 ? target - 4 : 25;
	const high = target > 0 ? target + 4 : 32;
	const full = Math.max(45, high + 10);
	// An arc of 270°, from the lower left round to the lower right.
	const angle = (value: number) => (-225 + (Math.min(value, full) / full) * 270) * (Math.PI / 180);
	const point = (value: number, r = 92) =>
		`${(r * Math.cos(angle(value))).toFixed(1)} ${(r * Math.sin(angle(value))).toFixed(1)}`;
	const arc = (from: number, to: number) =>
		`M${point(from)} A92 92 0 ${(to - from) / full > 2 / 3 ? 1 : 0} 1 ${point(to)}`;
	const state =
		elapsed === 0 ? "ready" : running ? "running" : elapsed < low ? "fast" : elapsed > high ? "slow" : "on";
	return (
		<button
			aria-label={running ? "Stop the shot" : "Start the shot"}
			className={styles.dial}
			onClick={onPress}
			type="button"
		>
			<svg aria-hidden="true" viewBox="-110 -110 220 190">
				<path className={styles.dialTrack} d={arc(0, full)} />
				<path className={styles.dialWindow} d={arc(low, high)} />
				{elapsed > 0 ? <path className={styles.dialFill} d={arc(0, elapsed)} data-state={state} /> : null}
				<text className={styles.dialTime} fontSize={48} textAnchor="middle" x={0} y={8}>
					{elapsed.toFixed(1)}
				</text>
				<text className={styles.dialSub} fontSize={11} textAnchor="middle" x={0} y={32}>
					{`seconds · target ${low}–${high}`}
				</text>
				<text className={styles.dialAct} fontSize={12} textAnchor="middle" x={0} y={72}>
					{running ? "Tap to stop" : elapsed > 0 ? "Tap to start again" : "Tap to start"}
				</text>
			</svg>
		</button>
	);
}

type Pour = { at: number; to: number };

/** The recipe's pours as times and totals: "0:45 60g" lines, each a pour's grams, or totals when they only grow to the water. */
function poursOf(steps: string, out: number): Pour[] {
	const found = steps
		.split("\n")
		.map((line) => /^\s*(\d+):(\d{2})\D+?(\d+(?:\.\d+)?)\s*g/i.exec(line))
		.filter((match) => match !== null)
		.map((match) => ({ at: Number(match[1]) * 60 + Number(match[2]), grams: Number(match[3]) }));
	const sum = found.reduce((total, each) => total + each.grams, 0);
	const totals =
		out > 0 &&
		Math.abs(sum - out) > out * 0.1 &&
		found.every((each, i) => i === 0 || each.grams > (found[i - 1]?.grams ?? 0));
	let total = 0;
	return found.map((each) => {
		total = totals ? each.grams : total + each.grams;
		return { at: each.at, to: total };
	});
}

/** The pours as a staircase of water over time, the clock on it, and what to pour next. */
function PourCoach({
	steps,
	out,
	elapsed,
	running,
	grams,
	onPress,
}: {
	readonly steps: string;
	readonly out: number;
	readonly elapsed: number;
	readonly running: boolean;
	/** The scale's grams, when it weighs: the water poured so far. */
	readonly grams?: number;
	readonly onPress: () => void;
}) {
	const pours = poursOf(steps, out);
	const last = pours.at(-1);
	const end = Math.max(210, (last?.at ?? 0) + 60);
	const top = Math.max(out, last?.to ?? 0, 1);
	const W = 320;
	const H = 150;
	const px = (time: number) => 10 + (Math.min(time, end) / end) * (W - 20);
	const py = (grams: number) => H - 10 - (grams / top) * (H - 30);
	let d = `M${px(0)} ${py(0)}`;
	let level = 0;
	for (const pour of pours) {
		d += ` L${px(pour.at)} ${py(level)} L${px(pour.at + 8)} ${py(pour.to)}`;
		level = pour.to;
	}
	d += ` L${px(end)} ${py(level)}`;
	const next = pours.find((pour) => pour.at > elapsed);
	const current = [...pours].reverse().find((pour) => pour.at <= elapsed);
	return (
		<button aria-label={running ? "Stop" : "Start"} className={styles.coach} onClick={onPress} type="button">
			<span className={styles.coachTime}>{seconds(elapsed).replace(" s", "")}</span>
			<span className={styles.quiet}>
				{pours.length === 0
					? running
						? "Tap to stop"
						: "Tap to start"
					: running
						? next === undefined
							? "Last pour done: let it draw down"
							: `Next pour in ${seconds(Math.max(0, next.at - elapsed))}, to ${next.to} g${
									grams === undefined ? "" : ` · now ${Math.round(grams)} g`
								}`
						: elapsed > 0
							? "Tap to start again"
							: `Tap to start · first pour to ${pours[0]?.to ?? 0} g`}
			</span>
			{pours.length === 0 ? null : (
				<svg aria-hidden="true" className={styles.coachChart} viewBox={`0 0 ${W} ${H}`}>
					<path className={styles.coachPlan} d={d} />
					{pours.map((pour) => (
						<text className={styles.coachLabel} key={pour.at} x={px(pour.at) + 10} y={py(pour.to) - 4}>
							{pour.to}
						</text>
					))}
					{elapsed > 0 ? (
						<line className={styles.coachNow} x1={px(elapsed)} x2={px(elapsed)} y1={8} y2={H - 6} />
					) : null}
					{current === undefined ? null : (
						<circle className={styles.coachDot} cx={px(elapsed)} cy={py(current.to)} r={5} />
					)}
				</svg>
			)}
		</button>
	);
}

export function Taste({
	held,
	start,
	go,
	back,
}: {
	readonly held: Held;
	readonly start: Draft;
	readonly go: Go;
	readonly back: (draft: Draft) => void;
}) {
	const [draft, setDraft] = useState(start);
	const action = useAction(held.plain);
	const bean = held.data.beans.find((each) => each.id === draft.bean);
	// The bean's earlier cups of this method, oldest first: the walk so far.
	const cups = held.data.brews
		.filter(
			(brew) =>
				brew.bean === draft.bean && draft.bean !== "" && brew.method === draft.method && brew.id !== draft.id,
		)
		.slice(0, 12)
		.reverse();
	const note = useRef<HTMLInputElement>(null);
	const picked = flavorsOf(draft.flavors);
	const bag = bagFlavors(bean?.notes ?? "");
	// The wheel opens or closes when the finger is lifted near the middle or away from it, never during the drag: opening it
	// scrolls the page, which moved the compass under a dragging finger, which closed it again, many times a second.
	const [near, setNear] = useState(start.tasted && Math.hypot(start.x, start.y) < NEAR);
	// The wheel opens below the compass: bring it up to the thumb once, when it opens.
	const wheel = useRef<HTMLElement>(null);
	useEffect(() => {
		if (near) wheel.current?.scrollIntoView({ block: "start", behavior: "smooth" });
	}, [near]);
	const save = async (tasted: boolean) => {
		const change: BrewChange = {
			...(draft.id === undefined ? {} : { id: draft.id }),
			method: draft.method,
			bean: draft.bean,
			recipe: draft.recipe,
			dose: numberOf(draft.dose),
			out: numberOf(draft.out),
			time: secondsOf(draft.time),
			temp: numberOf(draft.temp),
			grind: draft.grind.trim(),
			profile: draft.profile.trim(),
			steps: draft.steps.trim(),
			note: (note.current?.value ?? draft.note).trim(),
			rating: draft.rating,
			flavors: draft.flavors,
			x: tasted ? draft.x : 0,
			y: tasted ? draft.y : 0,
			tasted,
		};
		const done = await action.overlap((ctx) => held.plain.saveBrew(change, ctx));
		if (done.kind === "done") go({ kind: "cup", id: done.value.id, fresh: draft.id === undefined });
	};
	return (
		<div className={styles.flow}>
			<div className={styles.flowHead}>
				<Back label="Brew" onPress={() => back(draft)} />
				<span className={styles.quiet}>{beanName(bean)}</span>
			</div>
			<Heading level={1} size={3}>
				How did it taste?
			</Heading>
			<p className={styles.quietLine}>
				{draft.tasted ? wordsOf(draft) : "Tap where it landed. Earlier cups of this bag are the faint dots."}
			</p>
			<Compass
				cups={cups}
				label="Tap where the cup landed"
				onPick={(point) => setDraft({ ...draft, ...point, tasted: true })}
				onSettle={(point) => setNear(Math.hypot(point.x, point.y) < NEAR)}
				point={draft.tasted ? draft : undefined}
			/>
			{near ? (
				<section className={styles.flavors} ref={wheel}>
					<h2 className={styles.groupName}>Close to the middle: what do you taste?</h2>
					<p className={styles.quietLine}>
						{picked.length > 0
							? picked.join(", ")
							: bag.size > 0
								? "The bag's notes are outlined."
								: "Tap the flavours you find."}
					</p>
					<Wheel
						bag={bag}
						onToggle={(flavor) =>
							setDraft({
								...draft,
								flavors: (picked.includes(flavor)
									? picked.filter((each) => each !== flavor)
									: [...picked, flavor]
								).join(", "),
							})
						}
						picked={picked}
					/>
				</section>
			) : null}
			<Stars onChange={(rating) => setDraft({ ...draft, rating })} value={draft.rating} />
			<Input aria-label="Note" defaultValue={draft.note} placeholder="Note" ref={note} />
			<ErrorLine text={action.error} />
			<div className={styles.flowFoot}>
				<Button
					hierarchy="primary"
					className={styles.wide}
					disabled={action.pending || !draft.tasted}
					onClick={() => void save(true)}
				>
					Save cup
				</Button>
				<Button hierarchy="tertiary" disabled={action.pending} onClick={() => void save(false)}>
					Save without tasting
				</Button>
			</div>
		</div>
	);
}
