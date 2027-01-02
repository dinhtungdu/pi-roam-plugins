// A copy of the component `AskAssistant` in packages/assistants/ask.ts, as a plugin's build takes nothing from a folder beside it: a
// button that asks the assistant about a quote. It is nothing without Assistants, and where there is nobody to ask.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

export type AskProps = {
	/** Where what is asked about stands: in his own conversation there is nothing to ask him about it. */
	readonly session: SessionId | undefined;
	/** Whom to ask, by his id in the cast ("barista"); left out: the one in the bar, Alfred. */
	readonly assistant?: string;
	/**
	 * Draws the button. `ask` is called in the press itself: his popup opens with `what` in his message box after all that is
	 * there, the caret after it. Nothing is sent. `what` is a quote, Markdown that ends in a blank line; a screen, a chip named
	 * `title` carrying `line` (what is on it, in words) and the page's address; or a mention of your own type (`mentionPart`), as
	 * a chip. A chip is put in once however often it is asked. `at`: what
	 * was pressed, which his popup comes out of; left out, his face in the bar. `face` shows how he is (working, an answer
	 * waiting, failed), grey while nothing is on; `head` is his head alone, in colour, for inside a button.
	 */
	readonly children: (
		ask: (what: string | AskScreen | AskMention, at?: HTMLElement) => void,
		him: { readonly name: string; readonly face: ReactNode; readonly head: ReactNode },
	) => ReactNode;
};

export type AskScreen = { readonly title: string; readonly line: string };
/** A mention part, as `mentionPart` makes it. */
export type AskMention = {
	readonly kind: "mention";
	readonly type: string;
	readonly subject: unknown;
	readonly label: string;
};

/** Draws nothing where there is nobody to ask. A plugin names it by a copy of this line; without Assistants it is nothing as well. */
export const AskAssistant = plugin("tung.assistants").component<AskProps>("ask");
