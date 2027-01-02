// Asked about words on the page (`ask.ts`): he comes, and they stand as a quote in his message box.
import { Composer } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { createContext, useContext, useEffect } from "react";
import type { AskMention, AskProps, AskScreen } from "./ask.ts";
import { Face } from "./face.tsx";
import { anchors, callers } from "./its-acts.tsx";
import { ScreenMention, type ScreenSubject } from "./mention.ts";
import { useCast, useMine, useMood } from "./mine.ts";
import { assistantsPlugin } from "./plugin.ts";
import { useShown } from "./shown.ts";

/** Whose popup a message box is in; `""`: none's. */
export const InPopup = createContext("");

/** What is to go into his message box. A popup that never comes leaves nothing behind. */
let left:
	| {
			readonly to: string;
			readonly quote: string;
			readonly chip: AskMention | undefined;
			readonly files: File[];
			readonly until: number;
	  }
	| undefined;
const LEFT_FOR = 15_000;
const asked = new Set<() => void>();

/** `AskAssistant`: the one named, else the first in the bar, as by the key. */
export function AskHim({ session, assistant, children }: AskProps) {
	const cast = useCast();
	const him = cast.find(({ id, apps }) => (assistant === undefined ? apps === undefined : id === assistant));
	const mine = useMine();
	const his = mine?.data.houses.find(({ character }) => character === him?.id)?.session;
	const mood = useMood(his ?? "");
	const shown = useShown();
	if (him === undefined || mine === undefined || (his !== undefined && (his === session || his === shown)))
		return null;
	const ask = (what: string | AskScreen | AskMention, at?: HTMLElement) =>
		typeof what === "string"
			? askHim(what, [], him.id, at)
			: askHim("", [], him.id, at, "kind" in what ? what : mentionPart(ScreenMention, screenOf(what), what.title));
	return children(ask, {
		name: him.name,
		face: <Face inBar look={him.look} mood={mood} size={20} />,
		head: <Face head look={him.look} mood={mood} size={16} />,
	});
}

/** Opens the first assistant's popup with `quote` and `files` in his message box; false while his popup can't open yet. */
export function askHim(quote: string, files: File[] = [], to = "alfred", at?: HTMLElement, chip?: AskMention): boolean {
	const call = callers.get(to);
	if (call === undefined) return false;
	if (at !== undefined) anchors.set(to, at);
	left = { to, quote, chip, files, until: Date.now() + LEFT_FOR };
	call();
	for (const look of asked) look();
	return true;
}

/** Words selected on the page, as a Markdown quote that ends in a blank line; `""`: none. */
export const quoteOf = (selected: string): string =>
	selected === ""
		? ""
		: `${selected
				.split("\n")
				.map((line) => `> ${line}`)
				.join("\n")}\n\n`;

/**
 * As he is called: `quote` and `chip` go in his message box, unless something is on its way there already (`askHim`, whose call
 * this is).
 */
export function leave(to: string, quote: string, chip: AskMention | undefined): void {
	if (left !== undefined && left.to === to && left.until >= Date.now()) return;
	if (quote === "" && chip === undefined) return;
	left = { to, quote, chip, files: [], until: Date.now() + LEFT_FOR };
	for (const look of asked) look();
}

/** A screen as it is asked about: its words, bounded, and the page's address. */
const screenOf = ({ title, line }: { readonly title: string; readonly line: string }): ScreenSubject => ({
	title: title.slice(0, 120),
	line: line.slice(0, 2_000),
	address: (location.pathname + location.search).slice(0, 2_000),
});

/** Whether the message box has this chip already (a screen by its name and address): asked again, it isn't put in twice. */
const hasChip = (value: readonly unknown[], chip: AskMention) =>
	value.some((part) => {
		if (typeof part !== "object" || part === null) return false;
		const { type, subject } = part as { type?: unknown; subject?: unknown };
		if (type !== chip.type) return false;
		if (type !== ScreenMention.name) return JSON.stringify(subject) === JSON.stringify(chip.subject);
		const [one, other] = [subject, chip.subject] as Partial<ScreenSubject>[];
		return one?.title === other?.title && one?.address === other?.address;
	});

/**
 * By assistant, the chip put in his message box last: the one a chip of another screen takes the place of. Kept for the tab, as
 * his draft outlives a reload.
 */
const ours = {
	key: (to: string) => `${assistantsPlugin.id("chip")}.${to}`,
	get: (to: string): string | undefined => sessionStorage.getItem(ours.key(to)) ?? undefined,
	set: (to: string, id: string) => sessionStorage.setItem(ours.key(to), id),
};

/** Where chip `id` stands in `value`, a chip counting one and text its length (Elanor's offsets); `undefined`: not there. */
function offsetOf(value: readonly unknown[], id: string | undefined): number | undefined {
	if (id === undefined) return undefined;
	let at = 0;
	for (const part of value) {
		if (typeof part === "string") at += part.length;
		else if ((part as { id?: unknown }).id === id) return at;
		else at += 1;
	}
	return undefined;
}

/** In every message box, drawing nothing: in his popup's it puts the quote in. */
export function QuoteHand(): null {
	const actions = Composer.useActions();
	const whose = useContext(InPopup);
	useEffect(() => {
		if (whose === "") return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const look = () => {
			clearTimeout(timer);
			if (left === undefined || left.to !== whose || left.until < Date.now()) return;
			const value = actions.getValue();
			const chip = left.chip === undefined || hasChip(value, left.chip) ? undefined : { ...left.chip, id: uuidv7() };
			// The chip put in before, of another screen and still unsent, gives way to this one where it stands; the rest stays.
			const before = offsetOf(value, ours.get(whose));
			const put =
				chip === undefined
					? left.quote === "" || actions.insert([left.quote], { startLine: true })
					: before !== undefined
						? actions.insert([chip], { at: { start: before, end: before + 1 } }) &&
							(left.quote === "" || actions.insert([left.quote], { startLine: true }))
						: actions.insert(left.quote === "" ? [chip] : [chip, "\n\n", left.quote], { space: true });
			if (put) {
				if (chip !== undefined) ours.set(whose, chip.id);
				actions.attach(left.files);
				left = undefined;
				// With keys the cursor waits after it; on a touch screen his message box stays small, with no keyboard, until pressed.
				if (matchMedia("(pointer: fine)").matches) actions.focus({ at: "caret" });
			}
			// The field is ready only after its parts are.
			else timer = setTimeout(look, 50);
		};
		asked.add(look);
		look();
		return () => {
			asked.delete(look);
			clearTimeout(timer);
		};
	}, [actions, whose]);
	return null;
}
