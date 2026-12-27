// The Context tab: the documents, widgets and boards made in the workspace and its threads, the newest first, each a
// link opening it in the panel, and Add for someone who may make one.

import { Button } from "@earendil-works/elanor-react";
import type { KindName, SelectionRow, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import {
	ActionRow,
	AddIcon,
	AddThing,
	ErrorLine,
	RowList,
	RowSheet,
	useAction,
	useKindIcon,
	useLinks,
	useMessages,
	useNames,
	useSelection,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useRef, useState } from "react";
import styles from "./app.module.css";
import { Results } from "./contract.ts";
import { HoldState } from "./hold-state.tsx";
import { useMayMakeIn } from "./makes.ts";
import { messages } from "./messages.ts";

/** What was made in `workspace` and its threads (see the file's head). */
export function ContextTab({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const results = useSelection(Results, { workspace });
	const names = useTargetNames({
		workspaces: results.kind === "ready" ? results.rows.map(({ parent }) => parent) : [],
	});
	const action = useAction();
	if (results.kind !== "ready") return <HoldState hold={results} />;
	const none = results.rows.length === 0;
	return (
		<div className={none ? styles.empty : styles.list} data-coordinator-context="">
			{none ? t("noResults") : null}
			{results.rows.map((row) => (
				<ResultRow
					from={row.parent === workspace ? undefined : names.workspaces.get(row.parent)?.name}
					key={row.row}
					row={row}
				/>
			))}
			{results.moreAfter ? (
				<Button
					hierarchy="tertiary"
					onClick={() => action.run((ctx) => results.more(ctx))}
					pending={action.pending}
				>
					{t("more")}
				</Button>
			) : null}
			<ErrorLine text={action.error} />
			<Add main={none} workspace={workspace} />
		</div>
	);
}

/** One result: its kind's icon, its name, the thread it is from and when it was made. */
function ResultRow({ row, from }: { readonly row: SelectionRow<ThingId>; readonly from: string | undefined }) {
	const links = useLinks();
	const Icon = useKindIcon()(row.kind);
	return (
		<a
			className={styles.row}
			data-coordinator-result={row.row}
			href={links.href({ kind: "thing", workspace: row.parent, thing: row.row })}
		>
			<span aria-hidden="true" className={styles.sign}>
				<Icon />
			</span>
			<span className={styles.about}>
				<span className={styles.called}>{row.name}</span>
				{from === undefined ? null : <span className={styles.line}>{from}</span>}
			</span>
			<TimeAgo at={row.touchedAt} className={styles.time} />
		</a>
	);
}

/** What people put here themselves; widgets are the agents' to make. */
const ADDS = [DocumentKind, BoardKind];

/** Add, for someone who may put something here: what kind first, then Pi's own form for it. */
function Add({ workspace, main }: { readonly workspace: WorkspaceId; readonly main: boolean }) {
	const { t } = useMessages(messages);
	const names = useNames();
	const Icon = useKindIcon();
	const [step, setStep] = useState<"kinds" | KindName>();
	const chosen = useRef<KindName>(undefined);
	if (!useMayMakeIn(workspace, DocumentKind)) return null;
	const end = () => setStep(undefined);
	return (
		<div className={main ? undefined : styles.add}>
			<Button
				data-coordinator-add=""
				hierarchy={main ? "secondary" : "tertiary"}
				iconStart={<AddIcon />}
				onClick={() => setStep("kinds")}
			>
				{t("add")}
			</Button>
			{step === "kinds" ? (
				<RowSheet
					data={{ "data-coordinator-adds": "" }}
					Icon={AddIcon}
					line={null}
					// The form opens once this has gone.
					onClose={() => {
						setStep(chosen.current);
						chosen.current = undefined;
					}}
					title={t("add")}
				>
					{({ close }) => (
						<RowList>
							{ADDS.map(({ name }) => (
								<ActionRow
									data={{ "data-coordinator-add-kind": name }}
									Icon={Icon(name)}
									key={name}
									label={names.kind(name)}
									onChoose={() => {
										chosen.current = name;
										close();
									}}
									plain
								/>
							))}
						</RowList>
					)}
				</RowSheet>
			) : step === undefined ? null : (
				<AddThing onAdded={end} onClose={end} opens start={{ kind: step }} workspace={workspace} />
			)}
		</div>
	);
}
