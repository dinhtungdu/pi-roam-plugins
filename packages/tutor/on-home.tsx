// What Home shows of the topics (`at-home.ts`): the ones with reviews due and, where none is, the one to go on with, as
// what comes up today; the others by when they were last studied.
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { useHeldEach, useLinks, useMessages, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";
import { type HomeRow, homeRows } from "./at-home.ts";
import { AllTopics, type TopicId, TopicKind, TutorApp } from "./contract.ts";
import { TutorIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import { dueSkills, today } from "./rules.ts";

const READ = ["topic"] as const;
const NONE = [] as const;
const LIST = { workspace: PI_WORKSPACE, screen: tutorPlugin.id("on-home") };
const MINUTE = 60_000;

function OnHome({ onRows }: { readonly onRows: (rows: readonly HomeRow[]) => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const now = useNow();
	const all = useSelection(AllTopics, LIST);
	const listed = all.kind === "ready" ? all.rows : NONE;
	const holds = useHeldEach(
		TopicKind.contract,
		useMemo(() => listed.map(({ row, parent }) => ({ workspace: parent, thing: row as TopicId })), [listed]),
		READ,
	);
	const known = listed.flatMap(({ row, parent, name, touchedAt }, at) => {
		const hold = holds[at];
		return hold?.kind === "ready" ? [{ row, parent, name, at: touchedAt, topic: hold.held.data.topic }] : [];
	});
	const loading = all.kind === "loading" || holds.some(({ kind }) => kind === "loading");
	const up = today(known, now);
	const rows = known.map((one): HomeRow => {
		const { row, parent, name, at, topic } = one;
		const due = dueSkills(topic, now);
		const comes = up.includes(one);
		return {
			id: row,
			name,
			Icon: TutorIcon,
			href: links.href({ kind: "thing", workspace: parent, thing: row }, { kind: "app", app: TutorApp }),
			when: comes ? "next" : "last",
			at: comes ? (due[0]?.dueAt ?? at) : at,
			...(comes ? { line: due.length > 0 ? t("reviews", due.length) : t("goOn") } : {}),
		};
	});
	// Told again only when something of it changed.
	const told = JSON.stringify(rows);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `told` is what `rows` say.
	useEffect(() => {
		if (!loading) onRows(rows);
	}, [onRows, loading, told]);
	return null;
}

/** The time, told anew every minute: a review comes due on a page left open. */
function useNow(): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), MINUTE);
		return () => clearInterval(timer);
	}, []);
	return now;
}

export const ON_HOME = homeRows(tutorPlugin.name, OnHome);
