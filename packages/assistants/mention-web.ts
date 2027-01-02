// The person's own assistants in the `@` list, those that live somewhere already.
import type { FacetSelf, SessionId } from "@earendil-works/pi-roam/v1";
import { mentionPart, rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { ComputerIcon, SmartToyIcon } from "@earendil-works/pi-roam/v1/web";
import { mentionType, type SourceProps } from "@earendil-works/pi-roam/v1/web/mentions";
import { type ComponentProps, useEffect } from "react";
import { AssistantMention, type AssistantSubject, ScreenMention } from "./mention.ts";
import type { MentionAssistant } from "./mention-him.ts";
import { messages } from "./messages.ts";
import { useCast, useMine } from "./mine.ts";

export function assistantMention(self: FacetSelf): void {
	mentionType(self, AssistantMention, {
		title: messages.message("mentioned"),
		icon: SmartToyIcon,
		source: Source,
		open: ({ session }) => ({ kind: "target", target: { kind: "workspace", workspace: session } }),
	});
	// Only `AskAssistant` puts one in: nothing to suggest.
	mentionType(self, ScreenMention, { title: messages.message("screen"), icon: ComputerIcon });
}

function Source({ query, base, where, report }: SourceProps<AssistantSubject>) {
	const houses = useMine()?.data.houses;
	const cast = useCast();
	useEffect(() => {
		const items = (base ? (houses ?? []) : []).flatMap(({ character, session }) => {
			const name = cast.find(({ id }) => id === character)?.name;
			// In his own conversation he is `@pi`.
			if (name === undefined || session === "" || session === where.session) return [];
			const score = rankLabel(query, name);
			// Cast: a house holds its session's id as text, `""` until it is made.
			return score > 0 ? [{ key: session, subject: { session: session as SessionId }, label: name, score }] : [];
		});
		report({ query, items, done: true });
	}, [query, base, where.session, houses, report, cast]);
	return null;
}

/** `MentionAssistant`: the first of them. */
export function HimToMention({ children }: ComponentProps<typeof MentionAssistant>) {
	const him = useCast().find(({ apps }) => apps === undefined);
	const session = useMine()?.data.houses.find(({ character }) => character === him?.id)?.session ?? "";
	if (him === undefined || session === "") return null;
	// Cast: as above.
	return children({
		name: him.name,
		mention: mentionPart(AssistantMention, { session: session as SessionId }, him.name),
	});
}
