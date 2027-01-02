// Asked about words on the page (`ask.ts`): he comes, and they stand as a quote in his message box.
import { Composer } from "@earendil-works/elanor-react";
import { createContext, useContext, useEffect } from "react";
import type { AskProps } from "./ask.ts";
import { Face } from "./face.tsx";
import { anchors, callers } from "./its-acts.tsx";
import { useCast, useMine, useMood } from "./mine.ts";
import { useShown } from "./shown.ts";

/** Whose popup a message box is in; `""`: none's. */
export const InPopup = createContext("");

/** What is to go into his message box. A popup that never comes leaves nothing behind. */
let left: { readonly to: string; readonly quote: string; readonly files: File[]; readonly until: number } | undefined;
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
	const ask = (quote: string, at?: HTMLElement) => askHim(quote, [], him.id, at);
	return children(ask, { name: him.name, face: <Face inBar look={him.look} mood={mood} size={20} /> });
}

/** Opens the first assistant's popup with `quote` and `files` in his message box; false while his popup can't open yet. */
export function askHim(quote: string, files: File[] = [], to = "alfred", at?: HTMLElement): boolean {
	const call = callers.get(to);
	if (call === undefined) return false;
	if (at !== undefined) anchors.set(to, at);
	left = { to, quote, files, until: Date.now() + LEFT_FOR };
	call();
	for (const look of asked) look();
	return true;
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
			if (left.quote === "" || actions.insert([left.quote], { startLine: true })) {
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
