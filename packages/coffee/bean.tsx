// A bean's page and a cup's. The bean: its bag, what it is, the next change, and its walk: every tasted cup on the
// compass in order, the grind beside each, with the history under it. A cup: its numbers, where it landed, and the
// change for the next one, with the button to brew it.
import { Button, Card, Chip, Heading, SegmentedControl } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useRef, useState } from "react";
import { adviceFor, pointOf, seconds } from "./advice.ts";
import { AskBarista } from "./barista.tsx";
import styles from "./coffee.module.css";
import { Compass, wordsOf } from "./compass.tsx";
import type { Bean, Brew, BrewMethod, Recipe } from "./contract.ts";
import { PhaseTable, ShotChart } from "./lita.tsx";
import { machineOf } from "./machine.ts";
import {
	Back,
	beanName,
	Cover,
	day,
	draftOfBrew,
	Field,
	type Go,
	type Held,
	Icon,
	METHOD,
	nextDraft,
	numbersLine,
	PICTURES,
	ratioOf,
	restOf,
	sendPhoto,
} from "./parts.tsx";
import { PourDial, pointsOf } from "./pour.tsx";
import { bagFlavors, flavorsOf } from "./wheel.tsx";

/** The change for the next brew, with its reason. */
export function NextCard({
	change,
	why,
	label,
}: {
	readonly change: string;
	readonly why: string;
	readonly label: string;
}) {
	return <Card className={styles.next} description={why} label={label} value={change} />;
}

export function BeanPage({
	held,
	id,
	back,
	go,
}: {
	readonly held: Held;
	readonly id: string;
	readonly back: () => void;
	readonly go: Go;
}) {
	const bean = held.data.beans.find((each) => each.id === id);
	const brews = held.data.brews.filter((brew) => brew.bean === id);
	const methods = [...new Set(brews.map((brew) => brew.method))];
	const [method, setMethod] = useState<BrewMethod>(brews[0]?.method ?? "espresso");
	// A new bag opens with its fields, and they stay open while it is filled in.
	const [details, setDetails] = useState(bean !== undefined && bean.name === "");
	if (bean === undefined) return <Back label="Shelf" onPress={back} />;
	const mine = brews.filter((brew) => brew.method === method);
	const { draft, advice } = nextDraft(held, id, method);
	const rest = restOf(bean);
	const facts = [bean.roaster, bean.origin, bean.process, bean.variety, bean.roast].filter(Boolean).join(" · ");
	const walk = mine.slice(0, 12).reverse();
	const tasted = walk.filter((brew) => pointOf(brew).known);
	return (
		<>
			<Back label="Shelf" onPress={back} />
			<Cover bean={bean} className={styles.heroCover} />
			<Heading level={1} size={3}>
				{beanName(bean)}
			</Heading>
			{facts === "" ? null : <p className={styles.quietLine}>{facts}</p>}
			{rest === undefined ? null : (
				<p className={styles.quietLine}>{`Roasted ${bean.roasted} · day ${rest.days}, ${rest.window}`}</p>
			)}
			<AskBarista
				context={`the bag ${beanName(bean)} (${[facts, bean.notes].filter(Boolean).join(" · ") || "no details yet"})${rest === undefined ? "" : `, day ${rest.days} off roast`}, ${brews.length} cups so far.`}
			/>
			{bean.notes === "" ? null : <p className={styles.notes}>{bean.notes}</p>}
			{methods.length > 1 ? (
				<SegmentedControl.Root<BrewMethod>
					aria-label="Method"
					onValueChange={([each]) => each !== undefined && setMethod(each)}
					value={[method]}
				>
					{methods.map((each) => (
						<SegmentedControl.Item key={each} value={each}>
							{METHOD[each]}
						</SegmentedControl.Item>
					))}
				</SegmentedControl.Root>
			) : null}
			{advice === undefined ? null : (
				<NextCard
					change={advice.change}
					label={`Next ${method === "espresso" ? "shot" : "pour over"}`}
					why={advice.why}
				/>
			)}
			<Button hierarchy="primary" className={styles.wide} onClick={() => go({ kind: "brew", draft })}>
				{method === "espresso" ? "Pull a shot" : "Start a pour over"}
			</Button>
			{tasted.length === 0 ? null : (
				<section className={styles.walk}>
					<h2 className={styles.groupName}>The walk to the middle</h2>
					<Compass cups={walk} label={`${tasted.length} cups of ${beanName(bean)} on the compass`} />
				</section>
			)}
			<Flavors bean={bean} brews={brews} />
			<h2 className={styles.groupName}>
				{mine.length === 0 ? "No cups yet" : `${mine.length} ${mine.length === 1 ? "cup" : "cups"}`}
			</h2>
			<Cups brews={mine} go={go} />
			<Button
				hierarchy="tertiary"
				iconStart={<Icon name={details ? "down" : "right"} />}
				className={styles.fold}
				onClick={() => setDetails(!details)}
			>
				Details
			</Button>
			{details ? <BeanDetails back={back} bean={bean} held={held} /> : null}
		</>
	);
}

/** The shot as the machine reported it, on the same instrument as the live one, with its phases. */
function Trace({ trace, recipe }: { readonly trace: string; readonly recipe?: Recipe }) {
	let points: number[][] = [];
	try {
		points = JSON.parse(trace) as number[][];
	} catch {}
	if (points.length < 2) return null;
	const target = machineOf(recipe?.machine ?? "");
	return (
		<figure className={styles.trace}>
			<div className={styles.instrument}>
				<ShotChart points={points} target={target} />
			</div>
			<PhaseTable points={points} target={target} />
			<figcaption className={styles.quietLine}>
				Pressure, and flow beneath it, as the Lita measured the shot.
			</figcaption>
		</figure>
	);
}

/** What he tasted in this bag, most often first, beside what the bag says. */
function Flavors({ bean, brews }: { readonly bean: Bean; readonly brews: readonly Brew[] }) {
	const counts = new Map<string, number>();
	for (const brew of brews)
		for (const flavor of flavorsOf(brew.flavors)) counts.set(flavor, (counts.get(flavor) ?? 0) + 1);
	const bag = bagFlavors(bean.notes);
	if (counts.size === 0) return null;
	const mine = [...counts].sort((a, b) => b[1] - a[1]);
	const agreed = mine.filter(([flavor]) => bag.has(flavor)).length;
	return (
		<section className={styles.flavorSum}>
			<h2 className={styles.groupName}>You taste</h2>
			<div className={styles.chips}>
				{mine.map(([flavor, times]) => (
					<Chip.Root key={flavor} variant={bag.has(flavor) ? "outline" : "soft"}>
						<Chip.Label>{times > 1 ? `${flavor} ×${times}` : flavor}</Chip.Label>
					</Chip.Root>
				))}
			</div>
			{bag.size === 0 ? null : (
				<p className={styles.quietLine}>
					{agreed === 0
						? `The bag says ${[...bag].join(", ").toLowerCase()}; you haven't found it yet.`
						: `${agreed} of the bag's ${bag.size} notes found, outlined.`}
				</p>
			)}
		</section>
	);
}

/** Cups as rows: their numbers, where they landed, their stars. */
export function Cups({
	brews,
	go,
	name,
}: {
	readonly brews: readonly Brew[];
	readonly go: Go;
	readonly name?: (brew: Brew) => string;
}) {
	return (
		<div className={styles.list}>
			{brews.map((brew) => (
				<button className={styles.row} key={brew.id} onClick={() => go({ kind: "cup", id: brew.id })} type="button">
					<Icon name={brew.method === "pour" ? "pour" : "cup"} />
					<span className={styles.rowText}>
						<span className={styles.rowName}>{name?.(brew) ?? (numbersLine(brew) || METHOD[brew.method])}</span>
						<span className={styles.quiet}>
							{[
								name === undefined ? "" : numbersLine(brew),
								brew.tasted ? wordsOf(brew) : brew.taste,
								brew.flavors,
								brew.note,
							]
								.filter(Boolean)
								.join(" · ") || "not tasted"}
						</span>
					</span>
					<span className={styles.rowEnd}>
						{brew.rating > 0 ? <span className={styles.starsQuiet}>{"★".repeat(brew.rating)}</span> : null}
						<span>{day(brew.at)}</span>
					</span>
				</button>
			))}
		</div>
	);
}

function BeanDetails({ held, bean, back }: { readonly held: Held; readonly bean: Bean; readonly back: () => void }) {
	const action = useAction(held.plain);
	const picker = useRef<HTMLInputElement>(null);
	const id = bean.id;
	const save = (change: Partial<Bean>) => void action.overlap((ctx) => held.plain.saveBean({ id, ...change }, ctx));
	return (
		<div className={styles.form}>
			{(
				[
					["name", "Name"],
					["roaster", "Roaster"],
					["origin", "Origin"],
					["process", "Process"],
					["variety", "Variety"],
					["roast", "Roast"],
					["roasted", "Roasted (YYYY-MM-DD)"],
					["notes", "Tasting notes"],
					["price", "Price"],
					["comment", "Note"],
				] as const
			).map(([field, label]) => (
				<Field key={field} label={label} onSave={(value) => save({ [field]: value })} value={bean[field]} />
			))}
			<Field
				label="Weight (g)"
				numeric
				onSave={(value) => save({ weight: Number(value) || 0 })}
				value={bean.weight === 0 ? "" : String(bean.weight)}
			/>
			<ErrorLine text={action.error} />
			<div className={styles.actions}>
				<Button hierarchy="tertiary" iconStart={<Icon name="camera" />} onClick={() => picker.current?.click()}>
					{bean.photo === "" ? "Add photo" : "New photo"}
				</Button>
				{bean.photo === "" ? null : (
					<Button
						hierarchy="tertiary"
						iconStart={<Icon name="read" />}
						disabled={bean.reading}
						onClick={() => void action.overlap((ctx) => held.plain.readBag({ id }, ctx))}
					>
						{bean.reading ? "Reading…" : "Read the bag"}
					</Button>
				)}
				<Button
					hierarchy="tertiary"
					iconStart={<Icon name="check" />}
					onClick={() => save({ finished: !bean.finished })}
				>
					{bean.finished ? "Back on the shelf" : "Finished"}
				</Button>
				<Button
					hierarchy="tertiary"
					semantic="negative"
					iconStart={<Icon name="trash" />}
					onClick={() => {
						if (!confirm(`Delete ${beanName(bean)}? Its cups stay.`)) return;
						void action.overlap((ctx) => held.plain.remove({ part: "bean", id }, ctx));
						back();
					}}
				>
					Delete
				</Button>
			</div>
			<input
				accept={PICTURES}
				capture="environment"
				hidden
				onChange={(event) => {
					const [file] = event.target.files ?? [];
					if (file !== undefined) void sendPhoto(file, id);
					event.target.value = "";
				}}
				ref={picker}
				type="file"
			/>
		</div>
	);
}

export function CupPage({
	held,
	id,
	fresh,
	back,
	go,
}: {
	readonly held: Held;
	readonly id: string;
	readonly fresh: boolean;
	readonly back: () => void;
	readonly go: Go;
}) {
	const action = useAction(held.plain);
	const brew = held.data.brews.find((each) => each.id === id);
	if (brew === undefined) return <Back label="Bar" onPress={back} />;
	const bean = held.data.beans.find((each) => each.id === brew.bean);
	const recipe = held.data.recipes.find((each) => each.id === brew.recipe);
	const advice = adviceFor(brew, recipe, held.data.brews);
	const point = pointOf(brew);
	const facts = [
		METHOD[brew.method],
		new Date(brew.at).toLocaleString(undefined, {
			day: "numeric",
			month: "short",
			hour: "2-digit",
			minute: "2-digit",
		}),
		recipe?.name,
	]
		.filter(Boolean)
		.join(" · ");
	const again = () => {
		const { draft } = nextDraft(held, brew.bean, brew.method);
		go({ kind: "brew", draft });
	};
	return (
		<>
			<Back
				label={bean === undefined ? "Bar" : beanName(bean)}
				onPress={() => (bean === undefined ? back() : go({ kind: "bean", id: bean.id }))}
			/>
			<Heading level={1} size={3}>
				{beanName(bean)}
			</Heading>
			<p className={styles.quietLine}>{facts}</p>
			<AskBarista
				context={`a cup of ${beanName(bean)}: ${facts}; ${[numbersLine(brew), brew.volume > 0 ? `${brew.volume} ml` : "", ratioOf(brew)].filter(Boolean).join(" · ")}${point.known ? `; tasted ${wordsOf(point)}` : ""}${brew.flavors ? `, ${brew.flavors}` : ""}${brew.note ? ` — ${brew.note}` : ""} (brew id ${brew.id}).`}
			/>
			<p className={styles.numbersLine}>
				{[numbersLine(brew), brew.volume > 0 ? `${brew.volume} ml` : "", ratioOf(brew)].filter(Boolean).join(" · ")}
				{brew.rating > 0 ? <span className={styles.starsQuiet}>{` ${"★".repeat(brew.rating)}`}</span> : null}
			</p>
			{brew.trace === "" ? null : brew.method === "pour" ? (
				<PourDial
					earlier={held.data.brews
						.filter(
							(each) =>
								each.method === "pour" &&
								each.bean === brew.bean &&
								each.bean !== "" &&
								each.at < brew.at &&
								each.trace !== "",
						)
						.sort((a, b) => b.at - a.at)
						.slice(0, 2)
						.map((each) => pointsOf(each.trace))}
					out={brew.out}
					points={pointsOf(brew.trace)}
					steps={brew.steps}
				/>
			) : (
				<Trace recipe={recipe} trace={brew.trace} />
			)}
			{brew.time > 0 && recipe !== undefined && recipe.time > 0 ? (
				<p className={styles.quietLine}>{`Target ${seconds(recipe.time)}`}</p>
			) : null}
			{point.known ? (
				<div className={styles.cupCompass}>
					<Compass label={`Landed ${wordsOf(point)}`} point={point} />
					<p className={styles.notes}>{[wordsOf(point), brew.flavors, brew.note].filter(Boolean).join(" — ")}</p>
				</div>
			) : brew.note === "" ? null : (
				<p className={styles.notes}>{brew.note}</p>
			)}
			<NextCard
				change={advice.change}
				label={`Next ${brew.method === "espresso" ? "shot" : "pour over"}`}
				why={advice.why}
			/>
			<Button hierarchy="primary" className={styles.wide} onClick={again}>
				{fresh ? "Brew the next one" : "Brew again"}
			</Button>
			<ErrorLine text={action.error} />
			<div className={styles.actions}>
				<Button
					hierarchy="tertiary"
					iconStart={<Icon name="edit" />}
					onClick={() => go({ kind: "taste", draft: draftOfBrew(brew) })}
				>
					Taste again
				</Button>
				<Button
					hierarchy="tertiary"
					iconStart={<Icon name="edit" />}
					onClick={() => go({ kind: "brew", draft: draftOfBrew(brew) })}
				>
					Numbers
				</Button>
				<Button
					hierarchy="tertiary"
					iconStart={<Icon name="plus" />}
					onClick={() => go({ kind: "recipe", method: brew.method, from: brew.id })}
				>
					Save as recipe
				</Button>
				<Button
					hierarchy="tertiary"
					semantic="negative"
					iconStart={<Icon name="trash" />}
					onClick={() => {
						void action.overlap((ctx) => held.plain.remove({ part: "brew", id }, ctx));
						back();
					}}
				>
					Delete
				</Button>
			</div>
		</>
	);
}
