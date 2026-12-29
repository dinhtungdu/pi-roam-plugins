// A thread's report in the chat: one quiet line, the thread's sign and name and where it stands. A press unfolds the whole
// of it in its place, with the way to the thread and to what it made. Pi draws a message in a bubble under its sender's
// name; the line says that name, so `app.module.css` takes both off this one. Where the coordinator
// wrote about it, a curve leads there, and the line is only whose it is (`thread-rows.ts`).

import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Collapsible } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { ExpandMoreIcon, useKindIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useRef, useState } from "react";
import styles from "./app.module.css";
import type { Made, ReportData } from "./contract.ts";
import { Face } from "./face.tsx";
import { messages } from "./messages.ts";
import { useThreadRows } from "./thread-rows.ts";
import { lineOf } from "./words.ts";

const NONE: readonly Made[] = [];

/** The report's body (see the file's head). */
export function ReportBody({ entry, committed }: EntryRendererProps<ReportData>) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [open, setOpen] = useState(false);
	const report = useRef<HTMLDivElement>(null);
	useThreadRows(report);
	const { thread, outcome, text, made = NONE } = entry.data;
	const name = inputAuthor(committed)?.name ?? t("thread");
	const line = outcome === "failed" ? t("failed") : outcome === "missed" ? t("reportMissed") : lineOf(text);
	return (
		<Collapsible.Root
			className={styles.report}
			data-coordinator-report={thread}
			onOpenChange={(next: boolean) => setOpen(next)}
			open={open}
			ref={report}
		>
			<Collapsible.Trigger className={styles.reportLine}>
				<Face session={thread} size={16} status={outcome === "failed" ? "failed" : "idle"} />
				<span className={styles.reported}>
					<strong>{name}</strong>
					<span data-coordinator-says={outcome}>{` · ${line === "" ? t("reportEmpty") : line}`}</span>
				</span>
				<ExpandMoreIcon />
			</Collapsible.Trigger>
			<Collapsible.Panel className={styles.unfolded}>
				{text.trim() === "" ? null : <Markdown text={text} />}
				<div className={styles.ways}>
					{made.map((thing) => (
						<MadeLink key={thing.thing} made={thing} thread={thread} />
					))}
					<a href={links.href({ kind: "workspace", workspace: thread })}>{t("openThread")}</a>
				</div>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/** A document, widget or board of the thread's: opened beside the chat. */
function MadeLink({ made, thread }: { readonly made: Made; readonly thread: SessionId }) {
	const links = useLinks();
	const Icon = useKindIcon()(made.kind);
	return (
		<a data-coordinator-made={made.thing} href={links.href({ kind: "thing", workspace: thread, thing: made.thing })}>
			<Icon />
			<span>{made.name}</span>
		</a>
	);
}
