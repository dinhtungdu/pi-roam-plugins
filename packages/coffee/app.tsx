// The Coffee app: one loop through its places. The Bar is today: the bag on the bar, the change for the next cup with its
// numbers already in, and Brew. Brew and Taste are the flow a cup passes through (`brew.tsx`); each bean's page holds its
// walk and history (`bean.tsx`). The Shelf is the bags, the Recipes the shots' and pours' plans. One view at a time, kept
// in the component: Back returns.
import { Button, Heading, SegmentedControl } from "@earendil-works/elanor-react";
import { mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { type AppProps, ErrorLine, useAction, useHeld, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import { useEffect, useMemo, useRef, useState } from "react";
import { AddFrom, AskJames, JamesAsk, JamesHere, Says, ScreenLine } from "./barista.tsx";
import { BeanPage, CupPage, Cups } from "./bean.tsx";
import { BrewFlow, Taste } from "./brew.tsx";
import styles from "./coffee.module.css";
import { type Bean, type BrewMethod, Coffee, type Recipe, type RecipeChange } from "./contract.ts";
import { ProfileEditor } from "./lita.tsx";
import { BeanMention, BrewMention, beanLabel, brewLabel, RecipeMention, recipeLabel } from "./mentions.ts";
import {
	Back,
	beanName,
	Chip,
	Chips,
	Cover,
	type Draft,
	draftOfBrew,
	Field,
	type Go,
	type Held,
	Icon,
	METHOD,
	Num,
	nextDraft,
	numberOf,
	numbersLine,
	numberText,
	PICTURES,
	READ,
	restOf,
	secondsOf,
	sendPhoto,
	type View,
} from "./parts.tsx";
import type { Piece } from "./route.ts";

type Tab = "bar" | "shelf" | "recipes";
const TABS: [Tab, string][] = [
	["bar", "Bar"],
	["shelf", "Shelf"],
	["recipes", "Recipes"],
];

export function CoffeeAppView({ route }: AppProps<Piece>) {
	const hold = useHeld(Coffee, {}, READ);
	/** A brew's and its tasting's numbers: the page's, not the address's. */
	const [draft, setDraft] = useState<Draft>();
	/** Where Back from Brew goes. */
	const [from, setFrom] = useState<View>({ kind: "home", tab: "bar" });
	const view = useMemo(() => viewOf(route.value, draft), [route.value, draft]);
	const setView = (next: View) => {
		if (next.kind === "brew" || next.kind === "taste") setDraft(next.draft);
		// A logged cup takes its tasting's place: Back doesn't taste it again.
		if (route.value.kind === "taste" && next.kind !== "brew") route.replace(pieceOf(next));
		else route.go(pieceOf(next));
	};
	const shared = useSharedPhoneBar();
	const inBar = useNarrowViewport() && !shared;
	const top = useRef<HTMLDivElement>(null);
	/** What the screen shown said of itself (`Says`), for James. */
	const [said, setSaid] = useState<{ readonly view: unknown; readonly line: string }>();
	const screen = useMemo(() => ({ view, say: (at: unknown, line: string) => setSaid({ view: at, line }) }), [view]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: each new view starts at its top
	useEffect(() => {
		top.current?.scrollIntoView({ block: "start" });
	}, [view.kind, view.kind === "home" ? view.tab : ""]);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	const held = hold.kind === "ready" ? hold.held : undefined;
	const go: Go = (next) => {
		if (next.kind === "brew" && view.kind !== "taste" && view.kind !== "brew") setFrom(view);
		setView(next);
	};
	const home = (tab: Tab = "bar") => setView({ kind: "home", tab });
	const flowing = view.kind === "brew" || view.kind === "taste";
	const line = said?.view === view ? said.line : held === undefined ? "Coffee" : lineOf(view, held);
	const ask = (
		<AskJames
			line={line}
			mention={held === undefined ? undefined : mentionOf(view, held)}
			title={held === undefined ? "Coffee" : titleOf(view, held)}
		/>
	);

	return (
		<ScreenLine.Provider value={screen}>
			<JamesAsk.Provider value={ask}>
				<div className={styles.page} data-flow={flowing || undefined} data-tung-coffee="" ref={top}>
					{inBar ? <TitleBarTitle title={<span className={styles.inBar}>Coffee</span>} /> : null}
					{held === undefined ? null : view.kind === "home" ? (
						<>
							<div className={styles.head}>
								{inBar ? null : (
									<Heading level={1} size={2}>
										Coffee
									</Heading>
								)}
								<div className={styles.topRow}>
									<SegmentedControl.Root<Tab>
										aria-label="Coffee"
										onValueChange={([tab]) => tab !== undefined && home(tab)}
										value={[view.tab]}
									>
										{TABS.map(([each, label]) => (
											<SegmentedControl.Item key={each} value={each}>
												{label}
											</SegmentedControl.Item>
										))}
									</SegmentedControl.Root>
									<JamesHere />
								</div>
							</div>
							{view.tab === "bar" ? (
								<BarView go={go} held={held} />
							) : view.tab === "shelf" ? (
								<Shelf go={go} held={held} />
							) : (
								<RecipeList go={go} recipes={held.data.recipes} />
							)}
						</>
					) : view.kind === "bean" ? (
						<BeanPage back={() => home("shelf")} go={go} held={held} id={view.id} />
					) : view.kind === "brew" ? (
						<BrewFlow
							back={() => setView(from)}
							go={go}
							held={held}
							key={view.draft.id ?? "new"}
							start={view.draft}
						/>
					) : view.kind === "taste" ? (
						<Taste
							back={(draft: Draft) => setView({ kind: "brew", draft })}
							go={go}
							held={held}
							start={view.draft}
						/>
					) : view.kind === "cup" ? (
						<CupPage back={() => home("bar")} fresh={view.fresh === true} go={go} held={held} id={view.id} />
					) : (
						<RecipeForm
							back={() => home("recipes")}
							held={held}
							// A recipe opened by its id alone (a mention) has its own method.
							view={{
								...view,
								method: held.data.recipes.find((each) => each.id === view.id)?.method ?? view.method,
							}}
						/>
					)}
				</div>
			</JamesAsk.Provider>
		</ScreenLine.Provider>
	);
}

/** The screen a piece of the address names; a brew's without its numbers (after a reload) is the Bar. */
function viewOf(piece: Piece, draft: Draft | undefined): View {
	if (piece.kind === "brew" || piece.kind === "taste")
		return draft === undefined ? { kind: "home", tab: "bar" } : { kind: piece.kind, draft };
	return piece;
}

function pieceOf(view: View): Piece {
	return view.kind === "brew" || view.kind === "taste" ? { kind: view.kind } : view;
}

/** The record a page shows, as a chip of its own (`mentions.ts`); the lists, the Bar and a brew have none. */
function mentionOf(view: View, held: Held) {
	const bean = (id: string) => held.data.beans.find((each) => each.id === id);
	if (view.kind === "bean" && bean(view.id) !== undefined)
		return mentionPart(BeanMention, { id: view.id }, beanLabel(bean(view.id)));
	if (view.kind === "cup") {
		const brew = held.data.brews.find((each) => each.id === view.id);
		if (brew !== undefined) return mentionPart(BrewMention, { id: brew.id }, brewLabel(brew, bean(brew.bean)));
	}
	if (view.kind === "recipe") {
		const recipe = held.data.recipes.find((each) => each.id === view.id);
		if (recipe !== undefined) return mentionPart(RecipeMention, { id: recipe.id }, recipeLabel(recipe));
	}
	return undefined;
}

/** A screen's name on the chip James is asked with. */
function titleOf(view: View, held: Held): string {
	const bean = (id: string) => beanName(held.data.beans.find((each) => each.id === id));
	switch (view.kind) {
		case "home":
			return { bar: "Bar", shelf: "Shelf", recipes: "Recipes" }[view.tab];
		case "bean":
			return bean(view.id);
		case "cup": {
			const brew = held.data.brews.find((each) => each.id === view.id);
			return brew === undefined ? "A cup" : `Cup of ${bean(brew.bean)}`;
		}
		case "brew":
			return `Brew: ${bean(view.draft.bean)}`;
		case "taste":
			return `Tasting ${bean(view.draft.bean)}`;
		case "recipe": {
			const recipe = held.data.recipes.find((each) => each.id === view.id);
			return recipe === undefined
				? `New ${METHOD[view.method].toLowerCase()} recipe`
				: recipe.name || "Untitled recipe";
		}
	}
}

/** What a screen is, in a line, where it says nothing more of itself: with the ids James finds the records by. */
function lineOf(view: View, held: Held): string {
	const bean = (id: string) => held.data.beans.find((each) => each.id === id);
	switch (view.kind) {
		case "home":
			return { bar: "the Bar", shelf: "the Shelf, the list of bags", recipes: "the Recipes list" }[view.tab];
		case "bean":
			return `the bag ${beanName(bean(view.id))} (bean id ${view.id})`;
		case "cup":
			return `a cup (brew id ${view.id})`;
		case "brew":
			return `the Brew screen, ${METHOD[view.draft.method]} of ${beanName(bean(view.draft.bean))}`;
		case "taste":
			return `tasting a ${METHOD[view.draft.method]} of ${beanName(bean(view.draft.bean))}`;
		case "recipe": {
			const recipe = held.data.recipes.find((each) => each.id === view.id);
			return recipe === undefined
				? `a new ${METHOD[view.method]} recipe`
				: `the recipe ${recipe.name || "Untitled"} (recipe id ${recipe.id}, ${METHOD[recipe.method]})`;
		}
	}
}

/** The bag on the bar: the last one brewed while it is on the shelf, else the newest there. */
function onTheBar(held: Held, chosen: string | undefined): Bean | undefined {
	const open = held.data.beans.filter((bean) => !bean.finished);
	const last = held.data.brews.find((brew) => open.some((bean) => bean.id === brew.bean));
	return open.find((bean) => bean.id === chosen) ?? open.find((bean) => bean.id === last?.bean) ?? open[0];
}

function BarView({ held, go }: { readonly held: Held; readonly go: Go }) {
	const [chosen, setChosen] = useState<string>();
	const [picking, setPicking] = useState(false);
	const bean = onTheBar(held, chosen);
	const lastOfBean = held.data.brews.find((brew) => brew.bean === bean?.id);
	const [method, setMethod] = useState<BrewMethod | undefined>();
	const using: BrewMethod = method ?? lastOfBean?.method ?? "espresso";
	const open = held.data.beans.filter((each) => !each.finished);
	if (bean === undefined)
		return (
			<div className={styles.emptyBar}>
				<p>Your bags show here. Start with a photo of one.</p>
				<Button hierarchy="primary" className={styles.wide} onClick={() => go({ kind: "home", tab: "shelf" })}>
					Add a bag
				</Button>
			</div>
		);
	const { draft, advice, last } = nextDraft(held, bean.id, using);
	// A shot the machine logged by itself in the last hour, not yet tasted: tasting it is the one thing left to do.
	const fresh = held.data.brews.find(
		(brew) => brew.source === "lita" && !brew.tasted && Date.now() - brew.at < 3600_000,
	);
	const rest = restOf(bean);
	const plan = numbersLine({
		dose: numberOf(draft.dose),
		out: numberOf(draft.out),
		time: 0,
		grind: draft.grind,
		temp: numberOf(draft.temp),
	});
	return (
		<>
			{fresh === undefined ? null : (
				<section className={styles.fresh}>
					<span className={styles.label}>Shot from the Lita</span>
					<strong className={styles.planLine}>
						{[`${fresh.time} s`, fresh.volume > 0 ? `${fresh.volume} ml` : "", fresh.grind]
							.filter(Boolean)
							.join(" · ")}
					</strong>
					<Button
						className={styles.wide}
						hierarchy="primary"
						onClick={() => go({ kind: "taste", draft: draftOfBrew(fresh) })}
					>
						Taste it
					</Button>
				</section>
			)}
			<button className={styles.hero} onClick={() => go({ kind: "bean", id: bean.id })} type="button">
				<Cover bean={bean} className={styles.heroFill} />
				<span className={styles.heroShade} />
				{rest === undefined ? null : <RestRing days={rest.days} share={rest.share} />}
				<span className={styles.heroText}>
					<span className={styles.heroKicker}>On the bar</span>
					<span className={styles.heroName}>{beanName(bean)}</span>
					<span className={styles.heroLine}>
						{[bean.roaster, rest === undefined ? bean.roast : `${rest.window}`].filter(Boolean).join(" · ")}
					</span>
				</span>
			</button>
			{open.length > 1 ? (
				picking ? (
					<Chips>
						{open.map((each) => (
							<Chip
								key={each.id}
								on={each.id === bean.id}
								onPress={() => {
									setChosen(each.id);
									setMethod(undefined);
									setPicking(false);
								}}
								text={beanName(each)}
							/>
						))}
					</Chips>
				) : (
					<Button
						hierarchy="tertiary"
						iconStart={<Icon name="right" />}
						className={styles.fold}
						onClick={() => setPicking(true)}
					>
						Another bag
					</Button>
				)
			) : null}
			<section className={styles.next}>
				<div className={styles.nextHead}>
					<span className={styles.label}>{`Next ${using === "espresso" ? "shot" : "pour over"}`}</span>
					<SegmentedControl.Root<BrewMethod>
						aria-label="Method"
						density="compact"
						onValueChange={([each]) => each !== undefined && setMethod(each)}
						value={[using]}
					>
						{(["espresso", "pour"] as const).map((each) => (
							<SegmentedControl.Item key={each} value={each}>
								{METHOD[each]}
							</SegmentedControl.Item>
						))}
					</SegmentedControl.Root>
				</div>
				{plan === "" ? (
					<span className={styles.planEmpty}>The numbers come from your first cup.</span>
				) : (
					<strong className={styles.planLine}>{plan}</strong>
				)}
				{advice === undefined ? null : (
					<span className={styles.why}>
						<b>{advice.change}.</b> {advice.why}
					</span>
				)}
			</section>
			<Button hierarchy="primary" className={styles.huge} onClick={() => go({ kind: "brew", draft })}>
				{using === "espresso" ? "Pull a shot" : "Start a pour over"}
			</Button>
			<Says
				line={`the Bar. On the bar: ${beanName(bean)}${bean.roaster ? ` from ${bean.roaster}` : ""}${rest === undefined ? "" : `, day ${rest.days} off roast`}. Next ${using === "espresso" ? "shot" : "pour over"}: ${plan || "no numbers yet"}${advice === undefined ? "" : ` (${advice.change})`}.`}
			/>
			{last === undefined ? null : (
				<>
					<h2 className={styles.groupName}>Last cup</h2>
					<Cups brews={[last]} go={go} />
				</>
			)}
		</>
	);
}

/** Days off roast as a ring filling over a month, as his resting note counts them. */
function RestRing({ days, share }: { readonly days: number; readonly share: number }) {
	const length = 2 * Math.PI * 22;
	return (
		<svg aria-label={`Day ${days} off roast`} className={styles.ring} role="img" viewBox="0 0 56 56">
			<circle className={styles.ringTrack} cx="28" cy="28" r="22" />
			<circle
				className={styles.ringFill}
				cx="28"
				cy="28"
				r="22"
				strokeDasharray={`${(share * length).toFixed(1)} ${length.toFixed(1)}`}
				transform="rotate(-90 28 28)"
			/>
			<text className={styles.ringDays} textAnchor="middle" x="28" y="29">
				{days}
			</text>
			<text className={styles.ringWord} textAnchor="middle" x="28" y="40">
				days
			</text>
		</svg>
	);
}

function Shelf({ held, go }: { readonly held: Held; readonly go: Go }) {
	const picker = useRef<HTMLInputElement>(null);
	const [error, setError] = useState<string>();
	const [sending, setSending] = useState(false);
	const [showFinished, setShowFinished] = useState(false);
	const action = useAction(held.plain);
	const { beans, brews } = held.data;
	const open = beans.filter((bean) => !bean.finished);
	const finished = beans.filter((bean) => bean.finished);
	const add = async (file: File) => {
		setError(undefined);
		setSending(true);
		const id = await sendPhoto(file);
		setSending(false);
		if (id === undefined) return setError("Couldn't send the photo. Try again.");
		go({ kind: "bean", id });
	};
	const card = (bean: Bean) => {
		const rest = restOf(bean);
		const cups = brews.filter((brew) => brew.bean === bean.id).length;
		return (
			<button className={styles.card} key={bean.id} onClick={() => go({ kind: "bean", id: bean.id })} type="button">
				<Cover bean={bean} />
				{rest === undefined || bean.finished ? null : <RestBar days={rest.days} />}
				<span className={styles.cardName}>{beanName(bean)}</span>
				<span className={styles.quiet}>
					{rest === undefined
						? [bean.roaster, `${cups} cups`].filter(Boolean).join(" · ")
						: `Day ${rest.days} · ${rest.window}`}
				</span>
			</button>
		);
	};
	const first = drinkFirst(open);
	return (
		<>
			{first === undefined ? null : (
				<button className={styles.first} onClick={() => go({ kind: "bean", id: first.bean.id })} type="button">
					<span className={styles.label}>Drink first</span>
					<span>
						<strong>{beanName(first.bean)}</strong>
						{` · ${first.why}`}
					</span>
				</button>
			)}
			<div className={styles.gallery}>
				<button className={styles.addCard} disabled={sending} onClick={() => picker.current?.click()} type="button">
					<Icon name="camera" />
					<span>{sending ? "Sending…" : "Photo of the bag"}</span>
				</button>
				{open.map(card)}
			</div>
			<input
				accept={PICTURES}
				capture="environment"
				hidden
				onChange={(event) => {
					const [file] = event.target.files ?? [];
					if (file !== undefined) void add(file);
					event.target.value = "";
				}}
				ref={picker}
				type="file"
			/>
			<Button
				hierarchy="tertiary"
				iconStart={<Icon name="plus" />}
				className={styles.fold}
				onClick={async () => {
					const done = await action.overlap((ctx) => held.plain.saveBean({}, ctx));
					if (done.kind === "done") go({ kind: "bean", id: done.value.id });
				}}
			>
				Add without a photo
			</Button>
			<AddFrom go={(id) => go({ kind: "bean", id })} held={held} />
			<ErrorLine text={error ?? action.error} />
			{finished.length === 0 ? null : (
				<>
					<Button
						hierarchy="tertiary"
						iconStart={<Icon name={showFinished ? "down" : "right"} />}
						className={styles.fold}
						onClick={() => setShowFinished(!showFinished)}
					>
						{`Finished · ${finished.length}`}
					</Button>
					{showFinished ? (
						<div className={styles.gallery} data-finished="">
							{finished.map(card)}
						</div>
					) : null}
				</>
			)}
		</>
	);
}

/** The bag to drink first: the one nearest to fading among those at their best or good; else the first to be ready. */
function drinkFirst(open: readonly Bean[]): { bean: Bean; why: string } | undefined {
	const rested = open.flatMap((bean) => {
		const rest = restOf(bean);
		return rest === undefined ? [] : [{ bean, days: rest.days }];
	});
	const ready = rested.filter(({ days }) => days > 5 && days <= 30).sort((a, b) => b.days - a.days)[0];
	if (ready !== undefined) {
		const left = 30 - ready.days;
		return {
			bean: ready.bean,
			why:
				left <= 7
					? `${left} ${left === 1 ? "day" : "days"} before it fades`
					: `day ${ready.days}, ${ready.days <= 14 ? "at its best" : "good"}`,
		};
	}
	const resting = rested.filter(({ days }) => days <= 5).sort((a, b) => b.days - a.days)[0];
	if (resting !== undefined) {
		const wait = 6 - resting.days;
		return { bean: resting.bean, why: `ready in ${wait} ${wait === 1 ? "day" : "days"}` };
	}
	return undefined;
}

/** Days off roast on his resting windows, 0 to 40: resting, best, good, past; a dot where the bag is today. */
function RestBar({ days }: { readonly days: number }) {
	const at = (day: number) => `${(Math.min(day, 40) / 40) * 100}%`;
	return (
		<span aria-label={`Day ${days} off roast`} className={styles.restBar} role="img">
			<span className={styles.restZone} data-zone="resting" style={{ insetInlineStart: 0, inlineSize: at(6) }} />
			<span
				className={styles.restZone}
				data-zone="best"
				style={{ insetInlineStart: at(6), inlineSize: `calc(${at(15)} - ${at(6)})` }}
			/>
			<span
				className={styles.restZone}
				data-zone="good"
				style={{ insetInlineStart: at(15), inlineSize: `calc(${at(31)} - ${at(15)})` }}
			/>
			<span
				className={styles.restZone}
				data-zone="past"
				style={{ insetInlineStart: at(31), inlineSize: `calc(100% - ${at(31)})` }}
			/>
			<span className={styles.restDot} style={{ insetInlineStart: at(days) }} />
		</span>
	);
}

function RecipeList({ recipes, go }: { readonly recipes: readonly Recipe[]; readonly go: Go }) {
	return (
		<>
			{(["espresso", "pour"] as const).map((method) => (
				<section className={styles.group} key={method}>
					<div className={styles.groupHead}>
						<h2 className={styles.groupName}>{METHOD[method]}</h2>
						<Button
							hierarchy="tertiary"
							iconStart={<Icon name="plus" />}
							onClick={() => go({ kind: "recipe", method })}
						>
							New
						</Button>
					</div>
					<div className={styles.list}>
						{recipes
							.filter((recipe) => recipe.method === method)
							.map((recipe) => (
								<button
									className={styles.row}
									key={recipe.id}
									onClick={() => go({ kind: "recipe", id: recipe.id, method })}
									type="button"
								>
									<Icon name={method === "pour" ? "pour" : "cup"} />
									<span className={styles.rowText}>
										<span className={styles.rowName}>{recipe.name || "Untitled"}</span>
										<span className={styles.quiet}>
											{[numbersLine(recipe), recipe.profile].filter(Boolean).join(" · ")}
										</span>
									</span>
								</button>
							))}
					</div>
				</section>
			))}
		</>
	);
}

type RecipeDraft = Record<"dose" | "out" | "time" | "temp" | "grind" | "profile" | "steps" | "note", string>;

function RecipeForm({
	held,
	view,
	back,
}: {
	readonly held: Held;
	readonly view: Extract<View, { kind: "recipe" }>;
	readonly back: () => void;
}) {
	const action = useAction(held.plain);
	const recipe = view.id === undefined ? undefined : held.data.recipes.find((each) => each.id === view.id);
	const from = view.from === undefined ? undefined : held.data.brews.find((each) => each.id === view.from);
	const fromBean = held.data.beans.find((bean) => bean.id === from?.bean);
	const start = recipe ?? from;
	const [name, setName] = useState(recipe?.name ?? (fromBean === undefined ? "" : beanName(fromBean)));
	const [draft, setDraft] = useState<RecipeDraft>(() => ({
		dose: numberText(start?.dose ?? 0),
		out: numberText(start?.out ?? 0),
		time: numberText(start?.time ?? 0),
		temp: numberText(start?.temp ?? 0),
		grind: start?.grind ?? "",
		profile: start?.profile ?? "",
		steps: start?.steps ?? "",
		note: recipe?.note ?? "",
	}));
	const set = (field: keyof RecipeDraft) => (value: string) => setDraft({ ...draft, [field]: value });
	const espresso = view.method === "espresso";
	const [shaping, setShaping] = useState(false);
	const save = async () => {
		const change: RecipeChange = {
			...(recipe === undefined ? {} : { id: recipe.id }),
			method: view.method,
			name: name.trim(),
			dose: numberOf(draft.dose),
			out: numberOf(draft.out),
			time: secondsOf(draft.time),
			temp: numberOf(draft.temp),
			grind: draft.grind.trim(),
			profile: draft.profile.trim(),
			steps: draft.steps.trim(),
			note: draft.note.trim(),
		};
		const done = await action.overlap((ctx) => held.plain.saveRecipe(change, ctx));
		if (done.kind === "done") back();
	};
	return (
		<>
			<Back label="Recipes" onPress={back} />
			<Heading level={1} size={3}>
				{recipe === undefined ? `New ${METHOD[view.method].toLowerCase()} recipe` : recipe.name || "Untitled"}
			</Heading>
			<Field label="Name" onSave={setName} value={name} />
			<div className={styles.tiles}>
				<Num label="dose g" onChange={set("dose")} value={draft.dose} />
				<Num label={espresso ? "yield g" : "water g"} onChange={set("out")} value={draft.out} />
				<Num label={espresso ? "time s" : "time"} onChange={set("time")} value={draft.time} />
				<Num label="grind" onChange={set("grind")} text value={draft.grind} />
				<Num label="°C" onChange={set("temp")} value={draft.temp} />
			</div>
			{espresso && recipe !== undefined ? (
				recipe.machine !== "" || shaping ? (
					<ProfileEditor held={held} recipe={recipe} />
				) : (
					<Button
						className={styles.fold}
						hierarchy="tertiary"
						iconStart={<Icon name="plus" />}
						onClick={() => setShaping(true)}
					>
						Shape it for the Lita
					</Button>
				)
			) : null}
			{espresso ? (
				recipe?.machine ? null : (
					<Field
						area
						label="Profile: pressure or flow, preinfusion, basket"
						onSave={set("profile")}
						value={draft.profile}
					/>
				)
			) : (
				<Field area label="Pours, one a line (0:00 60g)" onSave={set("steps")} value={draft.steps} />
			)}
			<Field area label="Note" onSave={set("note")} value={draft.note} />
			<ErrorLine text={action.error} />
			<Button hierarchy="primary" className={styles.wide} disabled={action.pending} onClick={() => void save()}>
				Save recipe
			</Button>
			{recipe === undefined ? null : (
				<div className={styles.actions}>
					<Button
						hierarchy="tertiary"
						semantic="negative"
						iconStart={<Icon name="trash" />}
						onClick={() => {
							void action.overlap((ctx) => held.plain.remove({ part: "recipe", id: recipe.id }, ctx));
							back();
						}}
					>
						Delete
					</Button>
				</div>
			)}
		</>
	);
}

export const CoffeeIcon = () => <Icon name="cup" />;
