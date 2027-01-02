// Asked about words on the page (`ask.ts`): he comes, and they stand as a quote in his message box.
import { Composer } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { createContext, useContext, useEffect } from "react";
import type { AskProps } from "./ask.ts";
import { Face } from "./face.tsx";
import { anchors, callers } from "./its-acts.tsx";
import { ScreenMention, type ScreenSubject } from "./mention.ts";
import { useCast, useMine, useMood } from "./mine.ts";
import { useShown } from "./shown.ts";

/** Whose popup a message box is in; `""`: none's. */
export const InPopup = createContext("");

/** What is to go into his message box. A popup that never comes leaves nothing behind. */
let left:
	| {
			readonly to: string;
			readonly quote: string;
			readonly screen: ScreenSubject | undefined;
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
	const ask = (what: string | { readonly title: string; readonly line: string }, at?: HTMLElement) =>
		typeof what === "string" ? askHim(what, [], him.id, at) : askHim("", [], him.id, at, screenOf(what));
	return children(ask, { name: him.name, face: <Face inBar look={him.look} mood={mood} size={20} /> });
}

/** Opens the first assistant's popup with `quote` and `files` in his message box; false while his popup can't open yet. */
export function askHim(
	quote: string,
	files: File[] = [],
	to = "alfred",
	at?: HTMLElement,
	screen?: ScreenSubject,
): boolean {
	const call = callers.get(to);
	if (call === undefined) return false;
	if (at !== undefined) anchors.set(to, at);
	left = { to, quote, screen, files, until: Date.now() + LEFT_FOR };
	call();
	for (const look of asked) look();
	return true;
}

/** A screen as it is asked about: its words, bounded, and the page's address. */
const screenOf = ({ title, line }: { readonly title: string; readonly line: string }): ScreenSubject => ({
	title: title.slice(0, 120),
	line: line.slice(0, 2_000),
	address: (location.pathname + location.search).slice(0, 2_000),
});

const chipOf = (screen: ScreenSubject) => ({ ...mentionPart(ScreenMention, screen, screen.title), id: uuidv7() });

/** Whether the message box has a chip of this screen already: asked again, it isn't put in twice. */
const hasScreen = (value: readonly unknown[], { title, address }: ScreenSubject) =>
	value.some((part) => {
		if (typeof part !== "object" || part === null) return false;
		const { type, subject } = part as { type?: unknown; subject?: Partial<ScreenSubject> };
		return type === ScreenMention.name && subject?.title === title && subject.address === address;
	});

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
			const { screen } = left;
			const chip = screen === undefined || hasScreen(actions.getValue(), screen) ? undefined : chipOf(screen);
			if (
				chip !== undefined
					? actions.insert([chip], { space: true })
					: left.quote === "" || actions.insert([left.quote], { startLine: true })
			) {
				actions.attach(left.files);
				left = undefined;
				actions.focus({ at: "caret" });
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
