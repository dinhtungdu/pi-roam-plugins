// The person's own assistants in the `@` list, those that live somewhere already.
import type { FacetSelf, SessionId } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { SmartToyIcon } from "@earendil-works/pi-roam/v1/web";
import { mentionType, type SourceProps } from "@earendil-works/pi-roam/v1/web/mentions";
import { useEffect } from "react";
import { characterOf } from "./cast.ts";
import { AssistantMention, type AssistantSubject } from "./mention.ts";
import { messages } from "./messages.ts";
import { useMine } from "./mine.ts";

export function assistantMention(self: FacetSelf): void {
	mentionType(self, AssistantMention, {
		title: messages.message("mentioned"),
		icon: SmartToyIcon,
		source: Source,
		open: ({ session }) => ({ kind: "target", target: { kind: "workspace", workspace: session } }),
	});
}

function Source({ query, base, where, report }: SourceProps<AssistantSubject>) {
	const houses = useMine()?.data.houses;
	useEffect(() => {
		const items = (base ? (houses ?? []) : []).flatMap(({ character, session }) => {
			const name = characterOf(character)?.name;
			// In his own conversation he is `@pi`.
			if (name === undefined || session === "" || session === where.session) return [];
			const score = rankLabel(query, name);
			// Cast: a house holds its session's id as text, `""` until it is made.
			return score > 0 ? [{ key: session, subject: { session: session as SessionId }, label: name, score }] : [];
		});
		report({ query, items, done: true });
	}, [query, base, where.session, houses, report]);
	return null;
}
