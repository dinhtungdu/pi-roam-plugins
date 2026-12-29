// The scheduled tasks of a coordinator and its threads, as rows of the threads' list: each the Automation plugin's own thing
// (`AutomationKind`), a link that opens it, with when it runs next as its row says. With that plugin off there are none.

import type { SelectionRow, ThingId } from "@earendil-works/pi-roam/v1";
import { useKindIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import styles from "./app.module.css";
import { messages } from "./messages.ts";

/** What the row says of it: a part of `AutomationSummary` in contract.ts of github.com/badlogic/pi-roam-automation. */
type Said = { readonly phase?: "waiting" | "paused" | "done"; readonly nextAt?: number; readonly failed?: boolean };

/** Its summary is another plugin's: each field is looked at before it is used. */
const saidOf = ({ summary }: SelectionRow<ThingId>) => (summary ?? {}) as Said;

/** Those still to run, the next first, then the paused ones. */
export const stillToRun = (rows: readonly SelectionRow<ThingId>[]): readonly SelectionRow<ThingId>[] =>
	rows
		.filter((row) => saidOf(row).phase !== "done")
		.sort((a, b) => (saidOf(a).nextAt ?? Number.POSITIVE_INFINITY) - (saidOf(b).nextAt ?? Number.POSITIVE_INFINITY));

/** The rows of `rows`; `whose`: the thread one is of, none for the coordinator's own. */
export function Scheduled({
	rows,
	whose,
}: {
	readonly rows: readonly SelectionRow<ThingId>[];
	readonly whose: (row: SelectionRow<ThingId>) => string | undefined;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const iconOf = useKindIcon();
	const now = useNow();
	return rows.map((row) => {
		const Icon = iconOf(row.kind);
		const { phase, nextAt, failed } = saidOf(row);
		const words = [
			failed === true ? t("scheduleFailed") : undefined,
			phase === "paused" ? t("paused") : typeof nextAt === "number" ? until(nextAt - now) : undefined,
			whose(row),
		].filter((each) => each !== undefined);
		return (
			<a
				className={styles.row}
				data-coordinator-scheduled={row.row}
				href={links.href({ kind: "thing", workspace: row.parent, thing: row.row })}
				key={row.row}
			>
				<span aria-hidden="true" className={styles.sign}>
					<Icon />
				</span>
				<span className={styles.about}>
					<span className={styles.called}>{row.name}</span>
					<span className={styles.line}>{words.join(" · ")}</span>
				</span>
			</a>
		);
	});
}

/** "in 3 hours", in the page's language. */
function until(ms: number): string {
	const say = new Intl.RelativeTimeFormat(document.documentElement.lang || undefined, { numeric: "always" });
	const minutes = Math.max(1, Math.ceil(ms / 60_000));
	if (minutes < 60) return say.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	return hours < 48 ? say.format(hours, "hour") : say.format(Math.round(hours / 24), "day");
}

/** The time, looked at again each half minute. */
function useNow(): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}
