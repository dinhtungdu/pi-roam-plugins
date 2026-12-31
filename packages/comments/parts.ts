// What a comment's parts say: its words, and which agents it asks.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { MentionPart } from "@earendil-works/pi-roam/v1/mentions";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";

export const mentionsOf = (parts: readonly SendPart[]): MentionPart[] =>
	parts.filter((part): part is MentionPart => typeof part !== "string");

export const wordsOf = (parts: readonly SendPart[]): string =>
	parts.map((part) => (typeof part === "string" ? part : `@${part.label}`)).join("");

/** The sessions a comment asks: those its mentions name by `session`, as Pi's own agent, a session and an assistant do. */
export function askedIn(parts: readonly SendPart[]): SessionId[] {
	const found = mentionsOf(parts).flatMap(({ subject }) => {
		const session = (subject as { readonly session?: unknown } | null)?.session;
		return typeof session === "string" && session !== "" ? [session as SessionId] : [];
	});
	return [...new Set(found)];
}
