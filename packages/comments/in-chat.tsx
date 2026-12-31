// A comment in the conversation of the agent it asks: the page, the words it is on, and what it says.
import type { MentionTypeName } from "@earendil-works/pi-roam/v1/mentions";
import { type EntryRendererProps, MessageMention } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo } from "react";
import styles from "./comments.module.css";
import type { CommentData } from "./contract.ts";

export function InChat({ entry, session }: EntryRendererProps<CommentData>) {
	const { thing, name, mention, quote, text } = entry.data;
	const subject = useMemo(() => ({ workspace: session, thing }), [session, thing]);
	return (
		<div className={styles.inChat} data-comments-in-chat={entry.data.thread}>
			<div className={styles.inChatOn}>
				{/* Cast: a kind's mention type is named as the kind. */}
				<MessageMention label={name} subject={subject} type={mention as MentionTypeName} />
				{quote === "" ? null : <span className={styles.inChatQuote}>{quote}</span>}
			</div>
			<div>{text}</div>
		</div>
	);
}
