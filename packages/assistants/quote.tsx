// Asked about words on the page (`ask.ts`): he comes, and they stand as a quote in his message box.
import { Composer } from "@earendil-works/elanor-react";
import { createContext, useContext, useEffect } from "react";
import type { AskProps } from "./ask.ts";
import { Face } from "./face.tsx";
import { callers } from "./its-acts.tsx";
import { useHere, useMine } from "./mine.ts";
import { useShown } from "./shown.ts";

/** Whose popup a message box is in; `""`: none's. */
export const InPopup = createContext("");

/** What is to go into his message box. A popup that never comes leaves nothing behind. */
let left: { readonly to: string; readonly quote: string; readonly files: File[]; readonly until: number } | undefined;
const LEFT_FOR = 15_000;
const asked = new Set<() => void>();

/** `AskAssistant`: the first of them is the one asked, as by the key. */
export function AskHim({ session, children }: AskProps) {
	const [him] = useHere();
	const mine = useMine();
	const his = mine?.data.houses.find(({ character }) => character === him?.id)?.session;
	const shown = useShown();
	if (him === undefined || mine === undefined || (his !== undefined && (his === session || his === shown)))
		return null;
	const ask = (quote: string) => askHim(quote, [], him.id);
	return children(ask, { name: him.name, face: <Face look={him.look} mood="asleep" size={20} /> });
}

/** Opens the first assistant's popup with `quote` and `files` in his message box; false while his popup can't open yet. */
export function askHim(quote: string, files: File[] = [], to = "alfred"): boolean {
	const call = callers.get(to);
	if (call === undefined) return false;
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
