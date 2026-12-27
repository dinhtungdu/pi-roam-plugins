// The Context tab: what was put in the place itself for its agents, a file or folder (`sources.ts`) or anything else Pi can
// add (a note, an MCP server, a skill switch), each a link to its view, or to its Settings where it has none; then the
// documents, widgets and boards made there and in the threads, the newest first, each a link opening it in the panel; and
// Add for someone who may make one.

import { Button } from "@earendil-works/elanor-react";
import {
	idOf,
	type KindName,
	mayMake,
	type SelectionRow,
	type ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	AddIcon,
	AddThing,
	DescriptionIcon,
	ErrorLine,
	FolderIcon,
	MoreHorizIcon,
	Recommended,
	RowList,
	RowSheet,
	useAction,
	useComponent,
	useKindIcon,
	useLinks,
	useMessages,
	useNames,
	useRegistry,
	useSelection,
	useSheet,
	useTargetNames,
	useThing,
	useThings,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { FilePicker, FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { TimeAgo, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComponentType, useRef, useState } from "react";
import styles from "./app.module.css";
import { CoordinatorKind, RESULT_KINDS, Results } from "./contract.ts";
import { HoldState } from "./hold-state.tsx";
import { useMayMakeIn } from "./makes.ts";
import { messages } from "./messages.ts";
import { type Source, sourceIn, sourceName, sourceText } from "./sources.ts";

/** What was made in `workspace` and its threads (see the file's head). */
export function ContextTab({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const results = useSelection(Results, { workspace });
	const things = useThings(workspace, HERE);
	const names = useTargetNames({
		workspaces: results.kind === "ready" ? results.rows.map(({ parent }) => parent) : [],
	});
	const action = useAction();
	if (results.kind !== "ready") return <HoldState hold={results} />;
	if (things.kind !== "ready") return <HoldState hold={things} />;
	const put = things.rows.filter(({ kind }) => !ELSEWHERE.has(kind)).sort((a, b) => (a.thing < b.thing ? 1 : -1));
	const none = results.rows.length === 0 && put.length === 0;
	return (
		<div className={none ? styles.empty : styles.list} data-coordinator-context="">
			{none ? t("noResults") : null}
			{put.map(({ thing, kind, name }) => (
				<PutRow key={thing} kind={kind} name={name} thing={thing} workspace={workspace} />
			))}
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

const HERE = { from: "here" } as const;

/** The coordinator's own two, and what the results list already. */
const ELSEWHERE: ReadonlySet<string> = new Set(
	[CoordinatorKind, SessionDefaultsKind, ...RESULT_KINDS].map(({ name }) => name),
);

const TEXT = ["text"] as const;

/** What was put in the place, a file or folder with its path; its press opens it, or its Settings where that is all it has. */
function PutRow({
	workspace,
	thing,
	kind,
	name,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: ThingId;
	readonly kind: KindName;
	readonly name: string;
}) {
	const links = useLinks();
	const kindIcon = useKindIcon();
	const hold = useThing(InstructionsKind, workspace, idOf(InstructionsKind, { thing, kind }), TEXT);
	const text = hold.kind === "ready" ? hold.held.data.text : undefined;
	const source = text === undefined ? undefined : sourceIn(text);
	const Icon = source === undefined ? kindIcon(kind) : SOURCE_ICONS[source.kind];
	return (
		<a
			className={styles.row}
			data-coordinator-source={source?.kind ?? kind}
			href={links.href({ kind: "thing", workspace, thing })}
		>
			<span aria-hidden="true" className={styles.sign}>
				<Icon />
			</span>
			<span className={styles.about}>
				<span className={styles.called}>{name}</span>
				{source === undefined ? null : <span className={styles.line}>{source.path}</span>}
			</span>
		</a>
	);
}

export const SOURCE_ICONS = { file: DescriptionIcon, folder: FolderIcon } as const;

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

/** Beside those, the things that other plugins recommend for a project: a coordinator is one piece of work as that is. */
export function useRecommended(workspace: WorkspaceId): readonly KindName[] {
	const places = useRegistry(Recommended);
	const hold = useWorkspace(workspace, NO_READ);
	const makes = useWatch(hold.kind === "ready" ? hold.held.can.present?.makes : undefined);
	if (makes === undefined || places === undefined) return NO_READ;
	const kinds = (places.get(Project.name) ?? []).flatMap(({ app, kinds }) => (app === undefined ? kinds : []));
	const more = kinds.filter((kind) => "contract" in kind && !ELSEWHERE.has(kind.name) && mayMake(makes, kind));
	return [...new Set(more.map(({ name }) => name))];
}

/** What Add offers beside those. */
export const SOURCES = ["file", "folder"] as const;

/** `other`: all that Pi can add here. */
type Step = Source["kind"] | "other" | KindName;

const isSource = (step: Step): step is Source["kind"] => step === "file" || step === "folder";

/** Add, for someone who may put something here: what first, then Pi's own picker or form for it. */
function Add({ workspace, main }: { readonly workspace: WorkspaceId; readonly main: boolean }) {
	const { t } = useMessages(messages);
	const names = useNames();
	const links = useLinks();
	const Icon = useKindIcon();
	const pickers = { file: useComponent(FilePicker), folder: useComponent(FolderPicker) };
	const machine = useMachine(workspace);
	const hold = useWorkspace(workspace, NO_READ);
	const make = hold.kind === "ready" ? hold.held.can.make : undefined;
	const recommended = useRecommended(workspace);
	const action = useAction(make);
	const sheet = useSheet();
	const [step, setStep] = useState<"kinds" | "other" | KindName>();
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
		...[...ADDS.map(({ name }) => name), ...recommended].map((name) => ({
			step: name,
			label: names.kind(name),
			Icon: Icon(name),
		})),
		{ step: "other", label: t("otherAdds"), Icon: MoreHorizIcon },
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
				<Offers
					offers={offers}
					// The form opens once this has gone.
					onEnd={(next) => {
						if (next === undefined || !isSource(next)) return setStep(next);
						end();
						sheet.open(next);
					}}
					title={t("add")}
				/>
			) : step === "other" ? (
				// What it makes stands in the list; only a place, which doesn't, opens.
				<AddThing
					onAdded={(added) => {
						end();
						if (added.kind === "workspace") links.open({ kind: "workspace", workspace: added.workspace });
					}}
					onClose={end}
					workspace={workspace}
				/>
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

/** What may be added, in a sheet; `onEnd` runs once it has gone, with what was picked. */
export function Offers<Step extends string>({
	offers,
	title,
	onEnd,
}: {
	readonly offers: readonly { readonly step: Step; readonly label: string; readonly Icon: ComponentType }[];
	readonly title: string;
	readonly onEnd: (step: Step | undefined) => void;
}) {
	const chosen = useRef<Step>(undefined);
	return (
		<RowSheet
			data={{ "data-coordinator-adds": "" }}
			Icon={AddIcon}
			line={null}
			onClose={() => onEnd(chosen.current)}
			title={title}
		>
			{({ close }) => (
				<RowList>
					{offers.map(({ step, label, Icon }) => (
						<ActionRow
							data={{ "data-coordinator-add-kind": step }}
							Icon={Icon}
							key={step}
							label={label}
							onChoose={() => {
								chosen.current = step;
								close();
							}}
							plain
						/>
					))}
				</RowList>
			)}
		</RowSheet>
	);
}

/** The machine the coordinator and its threads begin on; none until known. */
function useMachine(workspace: WorkspaceId): MachineId | undefined {
	const nearest = useNearestDefaults(workspace);
	const location = nearest.kind === "ready" ? nearest.defaults?.location : undefined;
	if (location === undefined || location === null) return undefined;
	return location.kind === "folder" ? location.location.machine : location.machine;
}
