// The screen the page shows, whichever app draws it: the session on it, all of it in words, and it as a chip.
import { sessionOf, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { mentionPart, thingMentionType, WorkspaceMention } from "@earendil-works/pi-roam/v1/mentions";
import { SessionMention, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Target, useLocate, useMessageText, useNames, usePageView } from "@earendil-works/pi-roam/v1/web";
import type { AskMention } from "./ask.ts";
import { ScreenMention } from "./mention.ts";

/** The session shown; `""`: none. */
export function useShown(): string {
	const page = usePageView();
	const last = page.kind === "app" || page.kind === "target" ? page.path.at(-1) : undefined;
	return last?.kind === SessionWorkspace.name ? last.workspace : "";
}

/**
 * What is on the screen. `title`: in words, the nearest first: the document, board or person, the place it is in, and the app; `""`: not
 * known yet. `session`: the one shown, also inside an app's own screen, as a lesson is in its topic's; `""`: none.
 */
export function useScreen(): {
	readonly title: string;
	readonly session: string;
	readonly chip: AskMention | undefined;
} {
	const shown = useShown();
	const page = usePageView();
	const names = useNames();
	const text = useMessageText();
	const at = page.kind === "app" || page.kind === "target" ? page : undefined;
	const piece = at?.kind === "app" ? at.piece : at?.content.kind === "view" ? at.content.piece : [];
	const place = at?.path.at(-1);
	// A thing beside a session is in the app's own part of the address.
	const beside: Target | undefined =
		piece[0] === "~thing" && piece[1] !== undefined && place !== undefined
			? { kind: "thing", workspace: place.workspace, thing: piece[1] as ThingId }
			: undefined;
	const thing = beside ?? (at?.target?.kind === "thing" ? at.target : undefined);
	const located = useLocate(thing);
	const inside = shown === "" ? piece.find((part) => AN_ID.test(part) && part !== beside?.thing) : undefined;
	const held = useLocate(inside === undefined ? undefined : { kind: "workspace", workspace: inside as WorkspaceId });
	const last = held.kind === "ready" ? held.path.at(-1) : undefined;
	const within = last?.kind === SessionWorkspace.name ? last : undefined;
	if (at === undefined) return { title: "", session: "", chip: undefined };
	const row = located.kind === "ready" && "row" in located && "thing" in located.row ? located.row : undefined;
	const called = (kind: string, name: string) => `${kind} "${name.slice(0, 80)}"`;
	const title = [
		within === undefined ? "" : called(names.kind(within.kind), within.name),
		row === undefined ? "" : `${called(names.kind(row.kind), row.name)} (${row.kind})`,
		thing === undefined && at.target !== undefined && at.target.kind !== "workspace"
			? called(at.target.kind, at.end ?? "")
			: "",
		at.kind === "target" && at.face.kind === "settings" ? "its settings" : within === undefined ? partOf(piece) : "",
		// The nearest two places: a session and its project. The last above them all is Pi itself.
		...at.path
			.slice(1)
			.slice(-2)
			.reverse()
			.map(({ kind, name }) => `in ${called(names.kind(kind), name)}`),
		at.kind === "app" ? `in the app "${text(at.app.title)}"` : "",
	]
		.filter((part) => part !== "")
		.join(", ");
	const session = shown || (within?.workspace ?? "");
	return { title, session, chip: chipOf() };

	/**
	 * What is on the screen, as a chip: a thing, a session or a place by Pi's own mentions, so that his tools read it; else the
	 * screen, its name, these words and its address.
	 */
	function chipOf(): AskMention | undefined {
		if (at === undefined) return undefined;
		if (thing !== undefined && row !== undefined)
			return mentionPart(
				thingMentionType({ name: row.kind }),
				{ workspace: thing.workspace, thing: thing.thing },
				row.name,
			);
		const sessionRow = within ?? (place?.kind === SessionWorkspace.name ? place : undefined);
		if (sessionRow !== undefined)
			return mentionPart(SessionMention, { session: sessionOf(sessionRow.workspace) }, sessionRow.name);
		// A place, but not Pi itself, above them all.
		if (at.target?.kind === "workspace" && place !== undefined && at.path.length > 1)
			return mentionPart(WorkspaceMention, { workspace: place.workspace }, place.name);
		const name = at.kind === "app" ? text(at.app.title) : (at.end ?? "This page");
		return mentionPart(
			ScreenMention,
			{
				title: name.slice(0, 120),
				line: title.slice(0, 2_000),
				address: (location.pathname + location.search).slice(0, 2_000),
			},
			name.slice(0, 120),
		);
	}
}

const AN_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The part of an app or view that is in front; Coding's own (`~…`) by what they are, others as their address has them. */
function partOf([first, ...rest]: readonly string[]): string {
	if (first === undefined || first === "~thing") return "";
	const more = rest.join("/").slice(0, 100);
	if (first === "~side") return `the pane "${more}" in front`;
	if (first === "~inbox") return "the Inbox";
	if (first === "~settings") return "the settings";
	if (first === "~new") return "the start screen for a new session";
	return `at "${[first, more].filter((part) => part !== "").join("/")}"`;
}
