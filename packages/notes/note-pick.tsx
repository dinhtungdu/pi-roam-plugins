// A note found by its name: the last changed first until a word is typed.
import { Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import {
	CheckIcon,
	ChoiceRow,
	ErrorLine,
	type MakeProps,
	MenuBookIcon,
	RowList,
	SearchField,
	useAction,
	useHeld,
	useMakeState,
	useMessages,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useDeferredValue, useEffect, useEffectEvent, useMemo, useState } from "react";
import { type FoundNote, type NoteAt, VaultNotes } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./notes.module.css";
import { folderOf, matching, nameOf } from "./words.ts";

const NO_READ = [] as const;
const MOST = 30;
const DEVICE = { kind: ThisDevice } as const;

export function NotePick({
	workspace,
	chosen,
	onPick,
	blocked = false,
}: {
	readonly workspace: WorkspaceId;
	readonly chosen?: NoteAt | undefined;
	readonly onPick: (at: NoteAt) => void;
	readonly blocked?: boolean;
}) {
	const { t } = useMessages(messages);
	const devices = useThings(workspace, DEVICE);
	const machine = devices.kind === "ready" ? (devices.rows.at(-1)?.thing as MachineId | undefined) : undefined;
	const hold = useHeld(VaultNotes, machine === undefined ? undefined : { workspace, machine }, NO_READ);
	const vault = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction();
	const [found, setFound] = useState<{ readonly vaults: number; readonly notes: readonly FoundNote[] }>();
	const [query, setQuery] = useState("");
	const asked = useDeferredValue(query);
	const list = useEffectEvent(async (from: NonNullable<typeof vault>) => {
		const result = await action.run((ctx) => from.list({}, ctx));
		if (result.kind === "done") setFound(result.value);
	});
	useEffect(() => {
		if (vault !== undefined) void list(vault);
	}, [vault]);
	const rows = useMemo(() => (found === undefined ? undefined : matching(found.notes, asked, MOST)), [found, asked]);

	if (hold.kind === "unavailable" || (devices.kind === "ready" && machine === undefined))
		return <Text>{t("needsUse")}</Text>;
	const failed = hold.kind === "failed" ? hold.error : action.error;
	if (failed !== undefined) return <ErrorLine text={failed} />;
	if (found?.vaults === 0) return <Text>{t("noVault")}</Text>;
	return (
		<div className={styles.pick} data-notes-pick="">
			<SearchField data={{ "data-notes-find": "" }} onChange={setQuery} placeholder={t("find")} value={query} />
			{rows === undefined || machine === undefined ? null : rows.length === 0 ? (
				<Text className={styles.quiet}>{t("none")}</Text>
			) : (
				<RowList>
					{rows.map(({ vault, note, modified }) => {
						const current = chosen?.vault === vault && chosen.note === note;
						return (
							<ChoiceRow
								current={current}
								data={{ "data-notes-found": note }}
								description={folderOf(note) || undefined}
								disabled={blocked}
								end={current ? <CheckIcon /> : <TimeAgo at={modified} />}
								Icon={MenuBookIcon}
								key={`${vault}/${note}`}
								name={nameOf(note)}
								onChoose={() => onPick({ machine, vault, note })}
							/>
						);
					})}
				</RowList>
			)}
		</div>
	);
}

/** The make form: the note, and its name for the thing's. */
export function NoteMake({ workspace, blocked, onState }: MakeProps<NoteAt>) {
	const { t } = useMessages(messages);
	const [at, setAt] = useState<NoteAt>();
	useMakeState(
		onState,
		() =>
			at === undefined
				? { kind: "missing", line: t("pickOne") }
				: { kind: "ready", input: at, name: nameOf(at.note) },
		[at, t],
	);
	return <NotePick blocked={blocked} chosen={at} onPick={setAt} workspace={workspace} />;
}
