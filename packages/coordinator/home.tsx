// The app at home: every coordinated workspace the reader sees, wherever it is, in one list: those with something
// waiting for them first, with what is asked, then the last active, with what their threads are at. New makes one right
// below Pi, for someone who may.
//
// What waits comes from the reader's Inbox, one read for all rows.

import { type RolePlaceRow, Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeldEach, useLinks, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useMemo } from "react";
import styles from "./app.module.css";
import { lastActive, namesOf, useCoordinators, usePiToMakeIn, useWorking, type Working } from "./coordinators.ts";
import { Face } from "./face.tsx";
import { HoldState } from "./hold-state.tsx";
import { NewCoordinator } from "./make.tsx";
import { messages } from "./messages.ts";
import { EmptyPage, PageHead } from "./page-head.tsx";
import { coordinatorPlugin } from "./plugin.ts";
import { CoordinatorIcon } from "./sign.tsx";
import { useWaiting } from "./waiting.ts";

/** The list (see the file's head). */
export function CoordinatorsHome() {
	const { t } = useMessages(messages);
	const list = useCoordinators();
	const pi = usePiToMakeIn();
	const waiting = useWaitingByPlace();
	const sheet = useSheet();
	const rows = useMemo(() => (list.kind === "ready" ? sorted(list.rows, waiting) : NONE), [list, waiting]);
	const { working } = useWorking(rows);
	const begins =
		pi === undefined
			? undefined
			: { id: coordinatorPlugin.id("page-act"), label: t("newCoordinator"), begin: () => sheet.open(NEW) };
	if (list.kind !== "ready") return <HoldState hold={list} />;
	return (
		<div className={styles.page} data-coordinator-home="">
			<PageHead begins={begins} empty={rows.length === 0} name={t("app")} />
			{rows.length === 0 ? (
				<EmptyPage begins={begins} text={t(pi === undefined ? "noneShared" : "none")} />
			) : (
				<div className={styles.places}>
					{rows.map((row) => (
						<PlaceRow
							asks={waiting.get(row.workspace)}
							at={working.get(row.workspace)}
							key={row.workspace}
							row={row}
						/>
					))}
				</div>
			)}
			{sheet.isOpen(NEW) && pi !== undefined ? <NewCoordinator onClose={sheet.close} pi={pi} /> : null}
		</div>
	);
}

const NEW = "new";
const NONE: readonly RolePlaceRow[] = [];

/** `rows` with those that have something waiting first, then the last active. */
function sorted(rows: readonly RolePlaceRow[], waiting: ReadonlyMap<WorkspaceId, string>): readonly RolePlaceRow[] {
	const waits = ({ workspace }: RolePlaceRow) => (waiting.has(workspace) ? 1 : 0);
	return [...rows].sort((a, b) => waits(b) - waits(a) || lastActive(a, b));
}

/** What waits longest for the reader in each place: the first question of a session right below it. */
function useWaitingByPlace(): ReadonlyMap<WorkspaceId, string> {
	const waiting = useWaiting();
	const asked = useMemo(
		() => [...waiting].flatMap(([session, [first]]) => (first === undefined ? [] : [{ session, first }])),
		[waiting],
	);
	const places = useHeldEach(
		Workspace,
		useMemo(() => asked.map(({ session }) => ({ workspace: session })), [asked]),
		INFO,
	);
	return useMemo(() => {
		const words = new Map<WorkspaceId, string>();
		for (const [at, place] of places.entries()) {
			const parent = place.kind === "ready" ? place.held.data.info.parent : null;
			const question = asked[at]?.first.description;
			if (parent !== null && question !== undefined && !words.has(parent)) words.set(parent, question);
		}
		return words;
	}, [places, asked]);
}

const INFO = ["info"] as const;

/** As many of its threads as a row shows at work; its line names them all. */
const CREW = 3;

/** One coordinated workspace. */
function PlaceRow({
	row,
	asks,
	at,
}: {
	readonly row: RolePlaceRow;
	/** What waits for the reader there. */
	readonly asks: string | undefined;
	/** Its threads that work now. */
	readonly at: readonly Working[] | undefined;
}) {
	const links = useLinks();
	// The path from Pi down to it: Pi itself is no place worth naming.
	const place = row.path.length > 2 ? row.path.at(-2)?.name : undefined;
	const line = asks ?? (at === undefined ? place : namesOf(at));
	return (
		<a
			className={styles.row}
			data-coordinator-place={row.workspace}
			href={links.href({ kind: "workspace", workspace: row.workspace })}
		>
			<span aria-hidden="true" className={styles.sign} data-waits={asks === undefined ? undefined : ""}>
				<CoordinatorIcon />
			</span>
			<span className={styles.about}>
				<span className={styles.called}>{row.name}</span>
				{line === undefined ? null : (
					<span
						className={styles.line}
						data-coordinator-waits={asks === undefined ? undefined : ""}
						data-coordinator-works={asks === undefined && at !== undefined ? "" : undefined}
					>
						{line}
					</span>
				)}
			</span>
			{at === undefined ? null : (
				<span aria-hidden="true" className={styles.crew} data-coordinator-crew="">
					{at.slice(0, CREW).map(({ session }) => (
						<Face key={session} session={session} size={16} status="working" />
					))}
				</span>
			)}
			{row.activity === undefined ? null : <TimeAgo at={row.activity.touchedAt} className={styles.time} />}
		</a>
	);
}
