// The screen the page shows, whichever app draws it: the session on it, and all of it in words.
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Target, useLocate, useMessageText, useNames, usePageView } from "@earendil-works/pi-roam/v1/web";

/** The session shown; `""`: none. */
export function useShown(): string {
	const page = usePageView();
	const last = page.kind === "app" || page.kind === "target" ? page.path.at(-1) : undefined;
	return last?.kind === SessionWorkspace.name ? last.workspace : "";
}

/** What is on the screen, the nearest first: the document, board or person, the place it is in, and the app; `""`: not known yet. */
export function useScreen(): string {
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
	if (at === undefined) return "";
	const row = located.kind === "ready" && "row" in located && "thing" in located.row ? located.row : undefined;
	const called = (kind: string, name: string) => `${kind} "${name.slice(0, 80)}"`;
	return [
		row === undefined ? "" : `${called(names.kind(row.kind), row.name)} (${row.kind})`,
		thing === undefined && at.target !== undefined && at.target.kind !== "workspace"
			? called(at.target.kind, at.end ?? "")
			: "",
		at.kind === "target" && at.face.kind === "settings" ? "its settings" : partOf(piece),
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
}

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
