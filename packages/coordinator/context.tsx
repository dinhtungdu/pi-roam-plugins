// The Context tab: the files and folders its agents are told of (`sources.ts`), each a link to its words in Settings, then
// the documents, widgets and boards made in the workspace and its threads, the newest first, each a link opening it in the
// panel, and Add for someone who may make one.

import { Button } from "@earendil-works/elanor-react";
import { idOf, type KindName, type SelectionRow, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import {
	ActionRow,
	AddIcon,
	AddThing,
	DescriptionIcon,
	ErrorLine,
	FolderIcon,
	RowList,
	RowSheet,
	useAction,
	useComponent,
	useKindIcon,
	useLinks,
	useMessages,
	useNames,
	useSelection,
	useSheet,
	useTargetNames,
	useThing,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { FilePicker, FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { TimeAgo, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComponentType, useRef, useState } from "react";
import styles from "./app.module.css";
import { Results, Sources } from "./contract.ts";
import { HoldState } from "./hold-state.tsx";
import { useMayMakeIn } from "./makes.ts";
import { messages } from "./messages.ts";
import { type Source, sourceIn, sourceName, sourceText } from "./sources.ts";

/** What was made in `workspace` and its threads (see the file's head). */
export function ContextTab({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const results = useSelection(Results, { workspace });
	const sources = useSelection(Sources, { workspace });
	const names = useTargetNames({
		workspaces: results.kind === "ready" ? results.rows.map(({ parent }) => parent) : [],
	});
	const action = useAction();
	if (results.kind !== "ready") return <HoldState hold={results} />;
	if (sources.kind !== "ready") return <HoldState hold={sources} />;
	const none = results.rows.length === 0 && sources.rows.length === 0;
	return (
		<div className={none ? styles.empty : styles.list} data-coordinator-context="">
			{none ? t("noResults") : null}
			{sources.rows.map((row) => (
				<SourceRow key={row.row} row={row} />
			))}
			{sources.moreAfter ? (
				<Button
					hierarchy="tertiary"
					onClick={() => action.run((ctx) => sources.more(ctx))}
					pending={action.pending}
				>
					{t("more")}
				</Button>
			) : null}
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

const TEXT = ["text"] as const;

/** A file or folder with its path, or other instructions; its press opens its words, to change or remove. */
function SourceRow({ row }: { readonly row: SelectionRow<ThingId> }) {
	const links = useLinks();
	const kindIcon = useKindIcon();
	const hold = useThing(
		InstructionsKind,
		row.parent,
		idOf(InstructionsKind, { thing: row.row, kind: row.kind }),
		TEXT,
	);
	const text = hold.kind === "ready" ? hold.held.data.text : undefined;
	const source = text === undefined ? undefined : sourceIn(text);
	const Icon = source === undefined ? kindIcon(row.kind) : SOURCE_ICONS[source.kind];
	return (
		<a
			className={styles.row}
			data-coordinator-source={source?.kind ?? ""}
			href={links.href({ kind: "thing", workspace: row.parent, thing: row.row }, { kind: "settings" })}
		>
			<span aria-hidden="true" className={styles.sign}>
				<Icon />
			</span>
			<span className={styles.about}>
				<span className={styles.called}>{row.name}</span>
				{source === undefined ? null : <span className={styles.line}>{source.path}</span>}
			</span>
		</a>
	);
}

const SOURCE_ICONS = { file: DescriptionIcon, folder: FolderIcon } as const;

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

/** What Add offers beside those. */
const SOURCES = ["file", "folder"] as const;

type Step = Source["kind"] | KindName;

const isSource = (step: Step): step is Source["kind"] => step === "file" || step === "folder";

/** Add, for someone who may put something here: what first, then Pi's own picker or form for it. */
function Add({ workspace, main }: { readonly workspace: WorkspaceId; readonly main: boolean }) {
	const { t } = useMessages(messages);
	const names = useNames();
	const Icon = useKindIcon();
	const pickers = { file: useComponent(FilePicker), folder: useComponent(FolderPicker) };
	const machine = useMachine(workspace);
	const hold = useWorkspace(workspace, NO_READ);
	const make = hold.kind === "ready" ? hold.held.can.make : undefined;
	const action = useAction(make);
	const sheet = useSheet();
	const [step, setStep] = useState<"kinds" | KindName>();
	const chosen = useRef<Step>(undefined);
	const tells = useMayMakeIn(workspace, InstructionsKind) && machine !== undefined;
	if (!useMayMakeIn(workspace, DocumentKind)) return null;
	const end = () => setStep(undefined);
	const picking = SOURCES.find((kind) => sheet.isOpen(kind));
	const Picker = picking === undefined ? undefined : pickers[picking];
	const put = (source: Source) => {
		sheet.close();
		if (make === undefined) return;
		const args = { kind: InstructionsKind.name, name: sourceName(source.path), input: { text: sourceText(source) } };
		void action.run((ctx) => make.makeThing(args, ctx));
	};
	const offers: { step: Step; label: string; Icon: ComponentType }[] = [
		...(tells
			? SOURCES.filter((kind) => pickers[kind] !== undefined).map((kind) => ({
					step: kind,
					label: t(kind),
					Icon: SOURCE_ICONS[kind],
				}))
			: []),
		...ADDS.map(({ name }) => ({ step: name, label: names.kind(name), Icon: Icon(name) })),
	];
	return (
		<div className={main ? undefined : styles.add}>
			<Button
				data-coordinator-add=""
				hierarchy={main ? "secondary" : "tertiary"}
				iconStart={<AddIcon />}
				onClick={() => setStep("kinds")}
				pending={action.pending}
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
						const next = chosen.current;
						chosen.current = undefined;
						if (next === undefined || !isSource(next)) return setStep(next);
						end();
						sheet.open(next);
					}}
					title={t("add")}
				>
					{({ close }) => (
						<RowList>
							{offers.map((offer) => (
								<ActionRow
									data={{ "data-coordinator-add-kind": offer.step }}
									Icon={offer.Icon}
									key={offer.step}
									label={offer.label}
									onChoose={() => {
										chosen.current = offer.step;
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
			{picking === undefined || Picker === undefined || machine === undefined ? null : (
				<Picker
					machine={machine}
					onClose={sheet.close}
					onPick={(path) => put({ kind: picking, path })}
					workspace={workspace}
				/>
			)}
			<ErrorLine text={action.error} />
		</div>
	);
}

const NO_READ = [] as const;

/** The machine the coordinator and its threads begin on; none until known. */
function useMachine(workspace: WorkspaceId): MachineId | undefined {
	const nearest = useNearestDefaults(workspace);
	const location = nearest.kind === "ready" ? nearest.defaults?.location : undefined;
	if (location === undefined || location === null) return undefined;
	return location.kind === "folder" ? location.location.machine : location.machine;
}
