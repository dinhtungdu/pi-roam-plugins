// The person's Alfred as the page reads him: his session, how he is, and what he does or said last.
import { PI_WORKSPACE, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useMessages, useSelection } from "@earendil-works/pi-roam/v1/web";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { Awake } from "./awake.ts";
import { MyAlfred } from "./contract.ts";
import { doingOf } from "./doing.ts";
import type { Mood } from "./face.tsx";
import { messages } from "./messages.ts";
import { alfredPlugin } from "./plugin.ts";

const MINE = ["session", "thing"] as const;
const VIEW = ["view"] as const;

export function useMine() {
	const hold = useHeld(MyAlfred, {}, MINE);
	return hold.kind === "ready" ? hold.held : undefined;
}

function useAwakeRow(session: string) {
	const found = useSelection(Awake, { workspace: PI_WORKSPACE, screen: alfredPlugin.id("awake") });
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
export function useWords(session: string): string | undefined {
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
	if (mood === "failed") return t("stumbled");
	if (row?.attention === "needs-you") return t("asks");
	const doing = hold.kind === "ready" ? doingOf(hold.held.data.view) : undefined;
	switch (doing?.kind) {
		case undefined:
			return "";
		case "said":
			return doing.text;
		case "script":
			return t("looks");
		case "does":
			return doing.verb === "running" ? t("running") : t(doing.verb, doing.what);
	}
}
