// Making a coordinator. `NewCoordinator`, the app's own sheet, asks for a name, what it is for, what it builds on (`gather.tsx`)
// and the folder its threads work in: a new one of its own unless another is picked. `CoordinatorMake` is what Pi's "New" anywhere else asks beside the name,
// where the folder begins as the place's.

import { Button, Field, Input, TextArea } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { LocationChoice, LocationChoiceInput, LocationChoiceOrNull } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	FolderIcon,
	type MakeProps,
	RowList,
	SheetFrame,
	useAction,
	useLinks,
	useMakeState,
	useMessages,
	useWorkspace,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { LocationPicker, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import styles from "./app.module.css";
import { CoordinatedWorkspace, GOAL_MAX } from "./contract.ts";
import { Gather, type Gathered } from "./gather.tsx";
import { messages } from "./messages.ts";

/** A new coordinated workspace's make input, as the forms give it. */
export type CoordinatorInput = { goal?: string; location?: LocationChoiceInput; private?: boolean };

/** What it is for. */
function Goal({ goal, onWrite }: { readonly goal: string; readonly onWrite: (goal: string) => void }) {
	const { t } = useMessages(messages);
	return (
		<Field.Root>
			<Field.Label>{t("goal")}</Field.Label>
			<TextArea
				data-coordinator-goal=""
				maxLength={GOAL_MAX}
				onValueChange={onWrite}
				placeholder={t("goalExample")}
				rows={3}
				value={goal}
			/>
		</Field.Root>
	);
}

/** The folder its threads work in; `null` a new one. */
function Where({
	workspace,
	value,
	onPick,
}: {
	readonly workspace: WorkspaceId;
	readonly value: LocationChoiceOrNull;
	readonly onPick: (location: LocationChoice) => void;
}) {
	const { t } = useMessages(messages);
	return (
		<ValueRow
			control={<LocationPicker look="row" onChange={onPick} takes="choice" value={value} workspace={workspace} />}
			data={{ "data-coordinator-where": "" }}
			Icon={FolderIcon}
			label={t("where")}
		/>
	);
}

const inputOf = (goal: string, location: LocationChoice | undefined): CoordinatorInput => ({
	...(goal.trim() === "" ? {} : { goal: goal.trim() }),
	...(location === undefined ? {} : { location }),
});

/** The fields in Pi's own form. In a project they start with its folder. */
export function CoordinatorMake({ workspace, onState }: MakeProps<CoordinatorInput>) {
	const nearest = useNearestDefaults(workspace);
	const [goal, setGoal] = useState("");
	const [location, setLocation] = useState<LocationChoice>();
	useMakeState(onState, () => ({ kind: "ready", input: inputOf(goal, location) }), [goal, location]);
	const preset = nearest.kind === "ready" ? (nearest.defaults?.location ?? null) : null;
	return (
		<div className={styles.make} data-coordinator-make="">
			<Goal goal={goal} onWrite={setGoal} />
			<RowList>
				<Where onPick={setLocation} value={location ?? preset} workspace={workspace} />
			</RowList>
		</div>
	);
}

const NO_READ = [] as const;

/** The app's sheet: one below Pi, which opens once it is made. */
export function NewCoordinator({ pi, onClose }: { readonly pi: WorkspaceId; readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useWorkspace(pi, NO_READ);
	const make = hold.kind === "ready" ? hold.held.can.make : undefined;
	const action = useAction(make);
	const [name, setName] = useState("");
	const [goal, setGoal] = useState("");
	const [location, setLocation] = useState<LocationChoice>();
	// One that is made after the sheet was closed is made, and moves nothing.
	const open = useRef(true);
	useEffect(() => {
		open.current = true;
		return () => {
			open.current = false;
		};
	}, []);
	const [items, setItems] = useState<readonly Gathered[]>([]);
	// Made, and not given all of it yet: another press goes on with what is left, and makes no second one.
	const [made, setMade] = useState<WorkspaceId>();
	const place = useWorkspace(made, NO_READ);
	const put = place.kind === "ready" ? place.held.can.make : undefined;
	const giving = useAction(put);
	const show = (workspace: WorkspaceId) => {
		if (!open.current) return;
		links.open({ kind: "workspace", workspace });
		onClose();
	};
	const give = useEffectEvent(async () => {
		if (made === undefined || put === undefined) return;
		const given = await giving.run(async (ctx) => {
			for (const { key, kind, name, input } of items) {
				await put.makeThing({ kind, name, input }, ctx);
				setItems((all) => all.filter((item) => item.key !== key));
			}
		});
		if (given.kind === "done") show(made);
	});
	const may = put !== undefined;
	useEffect(() => {
		if (may) void give();
	}, [may]);
	const create = async (event: FormEvent) => {
		event.preventDefault();
		if (made !== undefined) return give();
		if (make === undefined || name.trim() === "") return;
		const args = { kind: CoordinatedWorkspace.name, name: name.trim(), input: inputOf(goal, location) };
		const done = await action.run((ctx) => make.makeWorkspace(args, ctx));
		if (done.kind !== "done") return;
		if (items.length === 0) show(done.value.workspace);
		else setMade(done.value.workspace);
	};
	return (
		<SheetFrame onClose={onClose} title={t("newCoordinator")}>
			<form className={styles.make} data-coordinator-make="" onSubmit={create}>
				<Field.Root>
					<Field.Label>{t("name")}</Field.Label>
					<Input
						autoFocus
						data-coordinator-make-name=""
						maxLength={200}
						onChange={(event) => setName(event.currentTarget.value)}
						placeholder={t("nameExample")}
						value={name}
					/>
				</Field.Root>
				<Goal goal={goal} onWrite={setGoal} />
				<Gather items={items} location={location} onChange={setItems} pi={pi}>
					<Where onPick={setLocation} value={location ?? null} workspace={pi} />
				</Gather>
				<ErrorLine text={action.error ?? giving.error} />
				<Button
					data-coordinator-make-go=""
					data-studio-ends=""
					disabled={name.trim() === ""}
					hierarchy="primary"
					pending={action.pending || giving.pending}
					type="submit"
				>
					{t("create")}
				</Button>
			</form>
		</SheetFrame>
	);
}
