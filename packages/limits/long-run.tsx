// What a command is about that runs for a while: a quiet line over the message field.
import { type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { createPortal, TerminalIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps, EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useState } from "react";
import { usePlaceInRow } from "./in-row.ts";
import styles from "./limits.module.css";
import { runningIn, WHILE } from "./long.ts";
import { messages } from "./messages.ts";

const VIEW = ["view"] as const;
/** When the page first saw a call, for as long as it is open. */
const seen = new Map<string, number>();

function useWords(session: SessionId, conversation: ConversationKey): string | undefined {
	const { t } = useMessages(messages);
	const hold = useHeld(AgentConversation, { session, conversation }, VIEW);
	const running = runningIn(hold.kind === "ready" ? hold.held.data.view : null, seen, Date.now());
	const [now, setNow] = useState(Date.now);
	const call = running?.call;
	useEffect(() => {
		if (call === undefined) return;
		const timer = setInterval(() => setNow(Date.now()), 5_000);
		return () => clearInterval(timer);
	}, [call]);
	if (running === undefined) return undefined;
	const ms = Math.max(now, Date.now()) - running.since;
	return ms < WHILE ? undefined : t("runs", running.about, Math.floor(ms / 60_000));
}

export function LongRunHere({ where }: ComposerButtonProps) {
	return where.session === undefined || where.conversation === undefined ? null : (
		<Line conversation={where.conversation} session={sessionOf(where.workspace)} />
	);
}

function Line({ session, conversation }: { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const words = useWords(session, conversation);
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const place = usePlaceInRow(anchor, words ?? "", styles.place ?? "");
	if (words === undefined) return null;
	return (
		<>
			<span className={styles.anchor} ref={setAnchor} />
			{place === undefined
				? null
				: createPortal(
						<div className={styles.line} data-limits-long="" data-studio-rests="">
							<TerminalIcon />
							<span>{words}</span>
						</div>,
						place,
					)}
		</>
	);
}

/** A run that was given up says so where its answer would stand. */
export function GaveUpSaid(_props: EntryRendererProps<{ minutes: number }>) {
	const { t } = useMessages(messages);
	return (
		<p className={styles.gaveUp} data-limits-gave-up="">
			{t("gaveUp")}
		</p>
	);
}
