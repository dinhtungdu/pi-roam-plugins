// What a new coordinator is given to build on before it is there: files, folders and what other plugins recommend for a
// project, a note, each picked as Context's Add picks it. Kept here as what would make it, and made in the place once
// that is (`make.tsx`).

import { Button, IconButton } from "@earendil-works/elanor-react";
import type { KindName, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import type { LocationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	ActionRow,
	AddIcon,
	CloseIcon,
	type MakeState,
	RowList,
	SheetFrame,
	useComponent,
	useKindIcon,
	useMessages,
	useNames,
	useSheet,
	useThings,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { FilePicker, FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { KindMake } from "@earendil-works/pi-roam/v1/web/kit";
import { type ComponentType, type ReactNode, useState } from "react";
import styles from "./app.module.css";
import { Offers, SOURCE_ICONS, SOURCES, useRecommended } from "./context.tsx";
import { messages } from "./messages.ts";
import { type Source, sourceName, sourceText } from "./sources.ts";

/** One thing to make in the new place. */
export type Gathered = {
	readonly key: number;
	readonly kind: KindName;
	readonly name: string;
	readonly input: unknown;
	/** What it is, where it is no kind of its own. */
	readonly source?: Source["kind"];
};

let keys = 0;
const DEVICE = { kind: ThisDevice } as const;

export function Gather({
	pi,
	location,
	items,
	onChange,
	children,
}: {
	readonly pi: WorkspaceId;
	/** Where it will work: files are looked for there. */
	readonly location: LocationChoice | undefined;
	readonly items: readonly Gathered[];
	readonly onChange: (items: readonly Gathered[]) => void;
	/** The rows after these, in the same list. */
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const kindIcon = useKindIcon();
	const pickers = { file: useComponent(FilePicker), folder: useComponent(FolderPicker) };
	const devices = useThings(pi, DEVICE);
	const device = devices.kind === "ready" ? (devices.rows.at(-1)?.thing as MachineId | undefined) : undefined;
	const machine =
		location === undefined ? device : location.kind === "folder" ? location.location.machine : location.machine;
	const recommended = useRecommended(pi);
	const sheet = useSheet();
	const [asks, setAsks] = useState(false);
	const picking = SOURCES.find((kind) => sheet.isOpen(kind));
	const Picker = picking === undefined ? undefined : pickers[picking];
	const making = recommended.find((kind) => sheet.isOpen(kind));
	const add = (item: Omit<Gathered, "key">) => {
		sheet.close();
		onChange([...items, { ...item, key: keys++ }]);
	};
	const offers: { step: string; label: string; Icon: ComponentType }[] = [
		...(machine === undefined ? [] : SOURCES.filter((kind) => pickers[kind] !== undefined)).map((kind) => ({
			step: kind,
			label: t(kind),
			Icon: SOURCE_ICONS[kind],
		})),
		...recommended.map((kind) => ({ step: kind, label: names.kind(kind), Icon: kindIcon(kind) })),
	];
	return (
		<>
			<RowList data={{ "data-coordinator-gather": "" }}>
				{items.map(({ key, kind, name, source }) => (
					<ValueRow
						control={
							<IconButton
								aria-label={`${t("remove")}: ${name}`}
								density="compact"
								hierarchy="tertiary"
								onClick={() => onChange(items.filter((item) => item.key !== key))}
							>
								<CloseIcon />
							</IconButton>
						}
						data={{ "data-coordinator-gathered": source ?? kind }}
						Icon={source === undefined ? kindIcon(kind) : SOURCE_ICONS[source]}
						key={key}
						label={name}
					/>
				))}
				{offers.length === 0 ? null : (
					<ActionRow
						data={{ "data-coordinator-gather-add": "" }}
						Icon={AddIcon}
						label={t("addContext")}
						onChoose={() => setAsks(true)}
						plain
					/>
				)}
				{children}
			</RowList>
			{asks ? (
				<Offers
					offers={offers}
					onEnd={(step) => {
						setAsks(false);
						if (step !== undefined) sheet.open(step);
					}}
					title={t("addContext")}
				/>
			) : null}
			{picking === undefined || Picker === undefined || machine === undefined ? null : (
				<Picker
					machine={machine}
					onClose={sheet.close}
					onPick={(path) =>
						add({
							kind: InstructionsKind.name,
							name: sourceName(path),
							input: { text: sourceText({ kind: picking, path }) },
							source: picking,
						})
					}
					workspace={pi}
				/>
			)}
			{making === undefined ? null : (
				<SheetFrame onClose={sheet.close} title={names.kind(making)}>
					<Make kind={making} onAdd={add} pi={pi} />
				</SheetFrame>
			)}
		</>
	);
}

/** The kind's own form, with Add in the place of Make. */
function Make({
	pi,
	kind,
	onAdd,
}: {
	readonly pi: WorkspaceId;
	readonly kind: KindName;
	readonly onAdd: (item: Omit<Gathered, "key">) => void;
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const [state, setState] = useState<MakeState<unknown>>({ kind: "waiting" });
	return (
		<div className={styles.make} data-coordinator-gather-make={kind}>
			<KindMake blocked={false} kind={kind} onState={setState} workspace={pi} />
			<div className={styles.stays}>
				<Button
					data-coordinator-gather-go=""
					data-studio-ends=""
					disabled={state.kind !== "ready"}
					hierarchy="primary"
					onClick={() => {
						if (state.kind === "ready") onAdd({ kind, name: state.name || names.kind(kind), input: state.input });
					}}
				>
					{t("add")}
				</Button>
			</div>
		</div>
	);
}
