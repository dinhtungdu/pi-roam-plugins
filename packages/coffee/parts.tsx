// What the Coffee screens share: the collection as the page holds it, photos fetched signed in, words for numbers and
// days, and the small parts (fields, chips, icons) every screen draws with.
import { Button, Chip as ElanorChip, Field as ElanorField, Input, TextArea } from "@earendil-works/elanor-react";
import { type Context, PAGE_SIGN_IN_STORAGE, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { ConfirmSheet, type useHeld } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { adviceFor, type Plan, seconds } from "./advice.ts";
import { JamesHere } from "./barista.tsx";
import styles from "./coffee.module.css";
import { type Bean, type Brew, type BrewMethod, type Coffee, PHOTO_PATH, type Recipe } from "./contract.ts";

export const READ = ["beans", "recipes", "brews", "lita"] as const;
export type Held = Extract<ReturnType<typeof useHeld<typeof Coffee, typeof READ>>, { kind: "ready" }>["held"];

/** Where the app is. A brew in the making carries its numbers from Brew to Taste. */
export type Draft = {
	id?: string;
	method: BrewMethod;
	bean: string;
	recipe: string;
	dose: string;
	out: string;
	time: string;
	temp: string;
	grind: string;
	profile: string;
	steps: string;
	note: string;
	rating: number;
	x: number;
	y: number;
	tasted: boolean;
	flavors: string;
	/** A pour over recorded from the scale, as the brew's `trace`; absent when nothing was recorded here. */
	trace?: string;
};
export type View =
	| { kind: "home"; tab: "bar" | "shelf" | "recipes" }
	| { kind: "bean"; id: string }
	| { kind: "brew"; draft: Draft }
	| { kind: "taste"; draft: Draft }
	| { kind: "cup"; id: string; fresh?: boolean }
	| { kind: "recipe"; id?: string; method: BrewMethod; from?: string };
export type Go = (view: View) => void;

/** What a photo may be: a phone's camera gives JPEG or HEIC. */
export const PICTURES = "image/jpeg,image/png,image/heic,image/heif,image/webp";
export const METHOD: Record<BrewMethod, string> = { espresso: "Espresso", pour: "Pour over" };
const DAY = 24 * 3600 * 1000;

/** Days off roast, and what his note on resting says of them: up to 5 resting, 6–14 best, 15–30 good, then past it. */
export function restOf(bean: Bean): { days: number; window: string; share: number } | undefined {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(bean.roasted)) return undefined;
	const days = Math.floor((Date.now() - Date.parse(`${bean.roasted}T00:00:00`)) / DAY);
	if (days < 0) return undefined;
	const window = days <= 5 ? "resting" : days <= 14 ? "at its best" : days <= 30 ? "good" : "past its best";
	return { days, window, share: Math.min(1, days / 30) };
}

export const beanName = (bean: Bean | undefined) =>
	bean === undefined ? "No bean" : bean.name || (bean.reading ? "Reading the bag…" : "New bean");
export const ratioOf = (brew: { dose: number; out: number }) =>
	brew.dose > 0 && brew.out > 0 ? `1:${(brew.out / brew.dose).toFixed(1)}` : undefined;
export const grams = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)} g`;
export const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
/** A brew's numbers in a line: "18 → 36 g · 28 s · 3.3". */
export function numbersLine(brew: Pick<Brew, "dose" | "out" | "time" | "grind" | "temp">): string {
	const amounts =
		brew.dose > 0 && brew.out > 0
			? `${brew.dose} → ${grams(brew.out)}`
			: brew.dose > 0
				? grams(brew.dose)
				: brew.out > 0
					? `→ ${grams(brew.out)}`
					: "";
	return [amounts, brew.time > 0 ? seconds(brew.time) : "", brew.grind, brew.temp > 0 ? `${brew.temp}°` : ""]
		.filter(Boolean)
		.join(" · ");
}

export const numberText = (value: number) => (value === 0 ? "" : String(value));
export const numberOf = (text: string) => Number(text.replace(",", ".")) || 0;
/** "1:20" or "80" as seconds. */
export const secondsOf = (text: string) => {
	const [minutes, rest] = text.split(":");
	return rest === undefined ? numberOf(text) : Number(minutes) * 60 + (Number(rest) || 0);
};

/** The brew after `last`, with the change its advice asked for; otherwise the recipe's numbers. */
export function nextDraft(
	held: Held,
	bean: string,
	method: BrewMethod,
): { draft: Draft; last?: Brew; advice?: ReturnType<typeof adviceFor> } {
	const { brews, recipes } = held.data;
	const last =
		brews.find((brew) => brew.method === method && brew.bean === bean && bean !== "") ??
		brews.find((brew) => brew.method === method);
	const recipe = recipes.find((each) => each.id === last?.recipe) ?? recipes.find((each) => each.method === method);
	const advice =
		last !== undefined && last.bean === bean
			? adviceFor(
					last,
					recipes.find((r) => r.id === last.recipe),
					brews,
				)
			: undefined;
	const from: Partial<Brew> & Plan = { ...(last ?? recipe ?? {}), ...(advice?.plan ?? {}) };
	return {
		last: last?.bean === bean ? last : undefined,
		advice,
		draft: {
			method,
			bean,
			recipe: last?.recipe ?? recipe?.id ?? "",
			dose: numberText(from.dose ?? 0),
			out: numberText(from.out ?? 0),
			time: "",
			temp: numberText(from.temp ?? 0),
			grind: from.grind ?? "",
			profile: from.profile ?? "",
			steps: last?.steps || recipe?.steps || "",
			note: "",
			rating: 0,
			x: 0,
			y: 0,
			tasted: false,
			flavors: "",
		},
	};
}

/** A saved brew as a draft again, to change it. */
export const draftOfBrew = (brew: Brew): Draft => ({
	id: brew.id,
	method: brew.method,
	bean: brew.bean,
	recipe: brew.recipe,
	dose: numberText(brew.dose),
	out: numberText(brew.out),
	time: numberText(brew.time),
	temp: numberText(brew.temp),
	grind: brew.grind,
	profile: brew.profile,
	steps: brew.steps,
	note: brew.note,
	rating: brew.rating,
	x: brew.x,
	y: brew.y,
	tasted: brew.tasted,
	flavors: brew.flavors,
});

/** A recipe's numbers over a draft. */
export const withRecipe = (draft: Draft, recipe: Recipe): Draft => ({
	...draft,
	recipe: recipe.id,
	dose: numberText(recipe.dose) || draft.dose,
	out: numberText(recipe.out) || draft.out,
	temp: numberText(recipe.temp) || draft.temp,
	grind: recipe.grind || draft.grind,
	profile: recipe.profile,
	steps: recipe.steps,
});

/** The page's sign-in, for what goes by `fetch`: Pi keeps it in storage, not in a cookie. */
const signedIn = (): HeadersInit => {
	const token = sessionStorage.getItem(PAGE_SIGN_IN_STORAGE) ?? localStorage.getItem(SIGN_IN_STORAGE);
	return token === null ? {} : { Authorization: `Bearer ${token}` };
};

// Photos are fetched signed in and kept for the page's life.
const photos = new Map<string, Promise<string | undefined>>();
export function usePhoto(id: string): string | undefined {
	const [url, setUrl] = useState<string>();
	useEffect(() => {
		if (id === "") {
			setUrl(undefined);
			return;
		}
		let kept = photos.get(id);
		if (kept === undefined) {
			kept = fetch(`${PHOTO_PATH}/${id}`, { headers: signedIn() })
				.then(async (answer) => (answer.ok ? URL.createObjectURL(await answer.blob()) : undefined))
				.catch(() => undefined);
			photos.set(id, kept);
		}
		let live = true;
		void kept.then((made) => live && setUrl(made));
		return () => {
			live = false;
		};
	}, [id]);
	return url;
}

/** The photo made at most 1600 wide or high, as a JPEG: a phone's photo is ten times that, and a gallery loads them all. */
async function smaller(file: File): Promise<Blob> {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(image.width * scale);
	canvas.height = Math.round(image.height * scale);
	canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.85));
}

/** Sends a photo: a new bean's bag without `bean`, read for its fields; otherwise that bean's new picture. */
export async function sendPhoto(file: File, bean?: string): Promise<string | undefined> {
	const body = await smaller(file).catch(() => file);
	const answer = await fetch(`${PHOTO_PATH}${bean === undefined ? "" : `?bean=${encodeURIComponent(bean)}`}`, {
		method: "POST",
		body,
		headers: { ...signedIn(), "Content-Type": "image/jpeg" },
	}).catch(() => undefined);
	if (answer?.ok !== true) return undefined;
	return ((await answer.json()) as { id: string }).id;
}

/** A bag's picture: its photo, or its name on the roast's colour. */
export function Cover({ bean, className }: { readonly bean: Bean | undefined; readonly className?: string }) {
	const url = usePhoto(bean?.photo ?? "");
	return (
		<span className={`${styles.cover} ${className ?? ""}`}>
			{url === undefined ? <span className={styles.initials}>{beanName(bean)}</span> : <img alt="" src={url} />}
		</span>
	);
}

/** The back link, with **Ask James** at the row's end (`JamesHere`, in `barista.tsx`) unless `alone`: the row gives him room. */
export function Back({
	onPress,
	label,
	alone = false,
}: {
	readonly onPress: () => void;
	readonly label: string;
	readonly alone?: boolean;
}) {
	const back = (
		<Button className={styles.back} hierarchy="tertiary" iconStart={<Icon name="back" />} onClick={onPress}>
			{label}
		</Button>
	);
	return alone ? (
		back
	) : (
		<div className={styles.topRow}>
			{back}
			<JamesHere />
		</div>
	);
}

/** A field that shows its value and saves when left. */
export function Field({
	label,
	value,
	onSave,
	numeric,
	area,
}: {
	readonly label: string;
	readonly value: string;
	readonly onSave: (value: string) => void;
	readonly numeric?: boolean;
	readonly area?: boolean;
}) {
	const [text, setText] = useState(value);
	useEffect(() => {
		setText(value);
	}, [value]);
	const leave = () => text !== value && onSave(text.trim());
	return (
		<ElanorField.Root>
			<ElanorField.Label>{label}</ElanorField.Label>
			{area ? (
				<TextArea onBlur={leave} onValueChange={setText} rows={3} value={text} />
			) : (
				<Input
					inputMode={numeric ? "decimal" : undefined}
					onBlur={leave}
					onChange={(event) => setText(event.currentTarget.value)}
					value={text}
				/>
			)}
		</ElanorField.Root>
	);
}

/** A number as a big tile, typed in place. */
export function Num({
	label,
	value,
	onChange,
	text,
}: {
	readonly label: string;
	readonly value: string;
	readonly onChange?: (value: string) => void;
	readonly text?: boolean;
}) {
	return (
		<label className={styles.num}>
			<input
				className={styles.numInput}
				inputMode={text ? "text" : "decimal"}
				onChange={(event) => onChange?.(event.target.value)}
				onFocus={(event) => event.target.select()}
				placeholder="–"
				readOnly={onChange === undefined}
				value={value}
			/>
			<span className={styles.label}>{label}</span>
		</label>
	);
}

export function Chips({ label, children }: { readonly label?: string; readonly children: ReactNode }) {
	return (
		<div className={styles.chipsBlock}>
			{label === undefined ? null : <span className={styles.label}>{label}</span>}
			<div className={styles.chips}>{children}</div>
		</div>
	);
}

export function Chip({
	text,
	on,
	onPress,
}: {
	readonly text: string;
	readonly on: boolean;
	readonly onPress: () => void;
}) {
	return (
		<ElanorChip.Root
			render={<button aria-pressed={on} onClick={onPress} type="button" />}
			variant={on ? "soft" : "outline"}
		>
			<ElanorChip.Label>{text}</ElanorChip.Label>
		</ElanorChip.Root>
	);
}

export function Stars({ value, onChange }: { readonly value: number; readonly onChange: (value: number) => void }) {
	return (
		<fieldset aria-label="Rating" className={styles.stars}>
			{[1, 2, 3, 4, 5].map((each) => (
				<button
					aria-label={`${each} of 5`}
					aria-pressed={value >= each}
					className={styles.star}
					key={each}
					onClick={() => onChange(value === each ? 0 : each)}
					type="button"
				>
					★
				</button>
			))}
		</fieldset>
	);
}

/** Thin lines, as Studio's icons: 24 by 24, 1.35 wide, round ends, no fill. */
const PATHS = {
	cup: "M5 9h11v5a5 5 0 01-5 5h-1a5 5 0 01-5-5zM16 10.5h1.5a2.5 2.5 0 010 5H16M8 3.5c0 1.5 1 1.5 1 3M11.5 3.5c0 1.5 1 1.5 1 3",
	pour: "M4 6h16l-6 7v5l-4 2v-7zM9 3h6",
	camera:
		"M4 8a2 2 0 012-2h2l1.5-2h5L16 6h2a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM12 9.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z",
	back: "M15 5l-7 7 7 7",
	right: "M9 6l6 6-6 6",
	down: "M6 9l6 6 6-6",
	plus: "M12 5v14M5 12h14",
	edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
	trash: "M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13",
	check: "M5 12.5l4.5 4.5L19 7",
	read: "M4 5h6a2 2 0 012 2v12a2 2 0 00-2-2H4zM20 5h-6a2 2 0 00-2 2v12a2 2 0 012-2h6z",
} as const;

export function Icon({ name }: { readonly name: keyof typeof PATHS }) {
	return (
		<svg
			aria-hidden="true"
			className={styles.svg}
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={1.35}
			viewBox="0 0 24 24"
		>
			<path d={PATHS[name]} />
		</svg>
	);
}

/** Delete at a page's end: a wide quiet red button, apart from the rest, and Pi's question before it takes anything away. */
export function DeleteButton({
	title,
	text,
	onDelete,
	onGone,
}: {
	readonly title: string;
	readonly text: string;
	readonly onDelete: (ctx: Context) => Promise<unknown>;
	/** Once it is deleted: leave the page. */
	readonly onGone: () => void;
}) {
	const [asking, setAsking] = useState(false);
	return (
		<>
			<Button
				hierarchy="tertiary"
				semantic="negative"
				className={styles.delete}
				iconStart={<Icon name="trash" />}
				onClick={() => setAsking(true)}
			>
				Delete
			</Button>
			{asking ? (
				<ConfirmSheet
					act="Delete"
					onClose={() => setAsking(false)}
					onConfirm={async (ctx) => {
						await onDelete(ctx);
						// Back closed the question while it ran: stay (Pi's ConfirmSheet aborts then).
						if (!ctx.abortSignal?.aborted) onGone();
					}}
					text={text}
					title={title}
				/>
			) : null}
		</>
	);
}
