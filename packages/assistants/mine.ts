// The person's assistants as the page reads them: his session, how he is, and what he does or said last.
import { PI_WORKSPACE, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useMessages, usePageView, useSelection } from "@earendil-works/pi-roam/v1/web";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { Awake } from "./awake.ts";
import { appearsIn, type Character } from "./character.ts";
import { MyAssistants } from "./contract.ts";
import { doingOf } from "./doing.ts";
import type { Mood } from "./face.tsx";
import { messages } from "./messages.ts";
import { assistantsPlugin } from "./plugin.ts";

const MINE = ["houses", "cast"] as const;
const VIEW = ["view"] as const;

export function useMine() {
	const hold = useHeld(MyAssistants, {}, MINE);
	return hold.kind === "ready" ? hold.held : undefined;
}

/** Every assistant there is; the first one Cmd+I calls. */
export const useCast = (): readonly Character[] => useMine()?.data.cast ?? [];

/** The id of the app the page shows; `undefined`: none. */
export function useApp(): string | undefined {
	const page = usePageView();
	return page.kind === "app" ? page.app.id : undefined;
}

/** Those who stand on this page: one kept to its app before those of every page, whom the key and a question reach first. */
export function useHere(): readonly Character[] {
	const app = useApp();
	const here = useCast().filter((him) => appearsIn(him, app));
	return [...here.filter(({ apps }) => apps !== undefined), ...here.filter(({ apps }) => apps === undefined)];
}

/** Where `him` lives; `undefined` until he was first called. */
export const useHouse = ({ id }: Character) => useMine()?.data.houses.find(({ character }) => character === id);

function useAwakeRow(session: string) {
	const found = useSelection(Awake, { workspace: PI_WORKSPACE, screen: assistantsPlugin.id("awake") });
	return found.kind === "ready" ? found.rows.find((each) => (each.row as string) === session) : undefined;
}

type Row = NonNullable<ReturnType<typeof useAwakeRow>>;

function moodOf(row: Row | undefined): Mood {
	if (row === undefined) return "asleep";
	if (row.attention === "needs-you") return "wants";
	return ({ working: "working", unread: "wants", failed: "failed", idle: "asleep" } as const)[markOf(row)];
}

export const useMood = (session: string): Mood => moodOf(useAwakeRow(session));

/** What he has to say now; `undefined` while there is nothing, `""` while he thinks. Read only while he is awake. */
export function useWords({ lines }: Character, session: string): string | undefined {
	const { t } = useMessages(messages);
	const row = useAwakeRow(session);
	const mood = moodOf(row);
	const main = ((row?.summary as SessionSummary | null | undefined)?.main ?? ROOT_MAIN) as ConversationKey;
	const at =
		session === "" || mood === "asleep"
			? undefined
			: { session: sessionOf(session as unknown as WorkspaceId), conversation: main };
	const hold = useHeld(AgentConversation, at, VIEW);
	if (mood === "asleep") return undefined;
	if (mood === "failed") return lines.failed;
	if (row?.attention === "needs-you") return lines.asks;
	const doing = hold.kind === "ready" ? doingOf(hold.held.data.view) : undefined;
	switch (doing?.kind) {
		case undefined:
			return "";
		case "said":
			return doing.text;
		case "script":
			return lines.looks;
		case "does":
			return doing.verb === "running" ? lines.runs : t(doing.verb, doing.what);
	}
}
