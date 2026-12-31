// What an agent is called: Pi is the one beside the person, of the session the page is open in. Every other has its session's name, as that is
// now, also where it was written to as "@pi" from there.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages, useTargetNames } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useMemo } from "react";
import type { Message, Thread } from "./contract.ts";
import { messages } from "./messages.ts";
import { askedIn } from "./parts.ts";

/** The name of the agent of `session`; `stored`: what it was called as it was written down. */
export type NameOf = (session: string, stored: string) => string;

const PI = "Pi";

/** `known`: the names are there; before, a name is empty. */
export function useAgentNames(
	threads: readonly Thread[],
	here: WorkspaceId,
): { readonly nameOf: NameOf; readonly known: boolean } {
	const { t } = useMessages(messages);
	const others = threads
		.flatMap(({ messages: said, waiting }) => [
			...waiting.map(({ session }) => session as string),
			...said.flatMap(({ author, parts }) => [
				...(author.kind === "agent" ? [author.session as string] : []),
				...askedIn(parts),
			]),
		])
		.filter((session) => session !== here);
	const key = [...new Set(others)].sort().join();
	// Cast: a session's id is its workspace's.
	const workspaces = useMemo(() => (key === "" ? [] : (key.split(",") as unknown as WorkspaceId[])), [key]);
	const { workspaces: names, loading } = useTargetNames({ workspaces });
	const nameOf = useCallback<NameOf>(
		(session, stored) => {
			if (session === here) return PI;
			const name = names.get(session as WorkspaceId)?.name;
			if (name !== undefined && name !== "") return name;
			if (loading) return "";
			// Not to be seen from here, or gone: never the name of the one beside.
			return stored.toLowerCase() === PI.toLowerCase() ? t("otherAgent") : stored;
		},
		[here, names, loading, t],
	);
	return { nameOf, known: !loading };
}

export const authorName = ({ author }: Pick<Message, "author">, nameOf: NameOf): string =>
	author.kind === "agent" ? nameOf(author.session, author.name) : author.name;

/** What a message says, its agents by their names from here. */
export function wordsFor(parts: readonly SendPart[], nameOf: NameOf): string {
	return parts
		.map((part) => {
			if (typeof part === "string") return part;
			const [session] = askedIn([part]);
			const name = session === undefined ? part.label : nameOf(session, part.label);
			return `@${name === PI ? "pi" : name}`;
		})
		.join("");
}
