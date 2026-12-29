// The agents' tools as steps in the transcript, in plain words with what each was about: a started thread by its title.

import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type CardCall, type ToolCard, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { Handed } from "./handed.tsx";
import { messages } from "./messages.ts";
import { toolName } from "./tool-names.ts";

/** A thread that was given work is a line of its own in the chat. */
const HANDS = { standalone: true, item: Handed } as const;

/** Gives each tool its card. */
export function coordinatorCards(self: FacetSelf): void {
	const card = (
		verb: Parameters<typeof toolName>[0],
		kind: "agent" | "read",
		text: Parameters<typeof messages.message>[0],
		about?: string,
		more: Pick<ToolCard, "standalone" | "item"> = {},
	) =>
		toolCard(self, toolName(verb), {
			describe: () => ({ kind, verb: messages.message(text) }),
			...(about === undefined ? {} : { description: (call: CardCall) => textOf(call, about) }),
			...more,
		});
	card("start", "agent", "cardStart", "title", HANDS);
	card("tell", "agent", "cardTell", "message", HANDS);
	card("stop", "agent", "cardStop");
	card("resolve", "agent", "cardResolve");
	card("look", "read", "cardLook");
	card("answers", "read", "cardAnswers");
	card("read", "read", "cardAnswers");
	card("message", "read", "cardAnswers");
	card("note", "agent", "cardNote", "line");
}

/** Argument `name` of `call` as one line, where it is a text. */
function textOf(call: CardCall, name: string): string | undefined {
	// Trust boundary: a call's arguments are the model's, never checked by the card.
	const value = call.args.kind === "object" ? call.args.value[name] : undefined;
	return typeof value === "string" && value.trim() !== "" ? value.trim().split("\n", 1)[0] : undefined;
}
