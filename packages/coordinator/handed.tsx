// A thread the coordinator started or told something, in the chat: a quiet line of its own that hangs from what the
// coordinator did (`app.module.css`), its session's sign, which walks while it works, and its name. A press opens it. The
// call says which thread that was (`handedTo` in `tools.ts`); one of before that was kept has the name it was given.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { markOf, reasonOf } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { useRef } from "react";
import styles from "./app.module.css";
import { Face } from "./face.tsx";
import { useThreadRows } from "./thread-rows.ts";

export function Handed({ call }: { readonly call: ItemCall }) {
	const line = useRef<HTMLDivElement>(null);
	useThreadRows(line);
	// Kept with the call as `handedTo` said it; a running script's has it in its details.
	const kept = (call.subject ?? call.details) as { readonly thread?: unknown } | null | undefined;
	const thread = typeof kept?.thread === "string" ? (kept.thread as SessionId) : undefined;
	const title = call.args.kind === "object" ? call.args.value.title : undefined;
	const named = typeof title === "string" ? title : undefined;
	return (
		<div className={styles.handed} data-coordinator-handed={thread ?? ""} ref={line}>
			{thread === undefined ? (
				<span className={styles.handedLine}>
					<ChatBubbleIcon />
					<span className={styles.reported}>{named}</span>
				</span>
			) : (
				<Thread named={named} thread={thread} />
			)}
		</div>
	);
}

const READ = ["info", "activity"] as const;
/** What a line says is no news: the list has that. */
const NO_MARKS = {};

function Thread({ thread, named }: { readonly thread: SessionId; readonly named: string | undefined }) {
	const links = useLinks();
	const hold = useWorkspace(thread, READ);
	const now = hold.kind === "ready" ? hold.held.data : undefined;
	const status = now === undefined ? undefined : { ...now.activity, marks: NO_MARKS };
	return (
		<a className={styles.handedLine} href={links.href({ kind: "workspace", workspace: thread })}>
			<Face
				reason={status && reasonOf(status)}
				session={thread}
				size={16}
				status={status === undefined ? "idle" : markOf(status)}
			/>
			<span className={styles.reported}>{now?.info.name ?? named}</span>
		</a>
	);
}
