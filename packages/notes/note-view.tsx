// The note as it is now, rendered. What is written is written in Obsidian; the page follows the file.
import { Markdown, type MarkdownLinkProps, markdownComponents } from "@earendil-works/elanor-markdown/react";
import { Button, ButtonLink, Text } from "@earendil-works/elanor-react";
import { Files } from "@earendil-works/pi-roam/v1/files";
import {
	EditIcon,
	ErrorLine,
	MenuBookIcon,
	RowList,
	SheetFrame,
	type ThingSettingsProps,
	type ThingViewProps,
	useAction,
	useHeld,
	useMessages,
	useSheet,
	useWatch,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { createContext, use, useEffect, useEffectEvent, useMemo, useState } from "react";
import { type NoteAt, type NoteKind, VaultNotes } from "./contract.ts";
import { messages } from "./messages.ts";
import { NotePick } from "./note-pick.tsx";
import styles from "./notes.module.css";
import { inMarkup, linkedNote, nameOf, resolved, shown } from "./words.ts";

export const NOTE_READ = ["at"] as const;
const NO_READ = [] as const;
const FOLLOW_MS = 4_000;
const PICKER = "note";

type Held = ThingViewProps<typeof NoteKind, typeof NOTE_READ>["held"];
type Workspace = ThingViewProps<typeof NoteKind, typeof NOTE_READ>["workspace"];
type Now = { readonly kind: "text"; readonly text: string } | { readonly kind: "gone" | "tooLarge" };

/** The note's text now, read again while the page is looked at. */
function useNote(workspace: Workspace, { machine, vault, note }: NoteAt) {
	const hold = useHeld(Files, { workspace, machine }, NO_READ);
	const files = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction();
	const [read, setRead] = useState<{ readonly path: string; readonly now: Now }>();
	const path = `${vault}/${note}`;
	const look = useEffectEvent(async (from: NonNullable<typeof files>, path: string) => {
		if (document.visibilityState !== "visible") return;
		const result = await action.run(async (ctx): Promise<Now> => {
			try {
				const content = await from.read({ path }, ctx);
				return content.kind === "text" ? { kind: "text", text: content.text } : { kind: "tooLarge" };
			} catch (error) {
				const cut = path.lastIndexOf("/");
				const there = await from.entry({ folder: path.slice(0, cut), name: path.slice(cut + 1) }, ctx);
				if (there.kind === "absent") return { kind: "gone" };
				throw error;
			}
		});
		if (result.kind !== "done") return;
		const now = result.value;
		// The same words again draw nothing again.
		setRead((before) =>
			before?.path === path && JSON.stringify(before.now) === JSON.stringify(now) ? before : { path, now },
		);
	});
	useEffect(() => {
		if (files === undefined) return;
		const again = () => void look(files, path);
		again();
		const timer = setInterval(again, FOLLOW_MS);
		document.addEventListener("visibilitychange", again);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", again);
		};
	}, [files, path]);
	const error = hold.kind === "unavailable" ? hold.why : hold.kind === "failed" ? hold.error : action.error;
	return { now: read?.path === path ? read.now : undefined, error };
}

export function NoteScreen({ held, workspace }: ThingViewProps<typeof NoteKind, typeof NOTE_READ>) {
	const { at } = held.data;
	const choose = useChoosing(held.can.edit, at ?? undefined, workspace);
	return at === null ? null : <NoteText at={at} choose={choose} inVault workspace={workspace} />;
}

/**
 * The note at `at`, read through `workspace`'s Files and followed. `inVault`: `at.vault` is the vault, so Edit and its
 * `[[links]]` open in Markup `choose`: another note is chosen there, for a note put at a place.
 */
export function NoteText({
	at,
	workspace,
	inVault,
	choose,
}: {
	readonly at: NoteAt;
	readonly workspace: Workspace;
	readonly inVault: boolean;
	readonly choose?: Choosing;
}) {
	const { t } = useMessages(messages);
	const { now, error } = useNote(workspace, at);
	const text = now?.kind === "text" ? now.text : undefined;
	const markdown = useMemo(() => (text === undefined ? undefined : shown(text)), [text]);
	return (
		<div className={styles.view} data-notes-view="">
			{now?.kind === "gone" ? (
				<div className={styles.gone} data-notes-gone="">
					<Text>{t("gone", nameOf(at.note))}</Text>
					{choose?.open === undefined ? null : (
						<Button hierarchy="secondary" onClick={choose.open}>
							{t("choose")}
						</Button>
					)}
				</div>
			) : inVault ? (
				<div className={styles.bar}>
					<ButtonLink
						className={styles.edit}
						data-notes-edit=""
						density="compact"
						hierarchy="tertiary"
						href={inMarkup(at.note)}
						iconStart={<EditIcon />}
					>
						{t("edit")}
					</ButtonLink>
				</div>
			) : null}
			{now?.kind === "tooLarge" ? <Text>{t("tooLarge")}</Text> : null}
			{markdown === undefined ? null : (
				<div className={styles.text} data-notes-text="">
					<Vault value={inVault ? { at, workspace } : undefined}>
						<Markdown breaks components={COMPONENTS} text={markdown} />
					</Vault>
				</div>
			)}
			<ErrorLine text={error} />
			{choose?.sheet}
		</div>
	);
}

const Vault = createContext<{ readonly at: NoteAt; readonly workspace: Workspace } | undefined>(undefined);

/**
 * A link to another note opens it in Markup; any other is Pi's. `[[Name]]` names no folder, so a press first finds the
 * note's path among the vault's notes, as Obsidian would; a person who may not list them gets the name at the top.
 */
function NoteLink(props: MarkdownLinkProps) {
	const vault = use(Vault);
	const note = props.target.kind === "local" ? linkedNote(props.target.raw) : undefined;
	const machine = vault?.at.machine;
	const hold = useHeld(
		VaultNotes,
		vault === undefined || machine === undefined ? undefined : { workspace: vault.workspace, machine },
		NO_READ,
	);
	const action = useAction();
	if (vault === undefined || note === undefined) return <markdownComponents.link {...props} />;
	const direct = note.endsWith(".md") ? note : `${note}.md`;
	const open = async (event: React.MouseEvent) => {
		const list = hold.kind === "ready" ? hold.held.plain : undefined;
		if (list === undefined || note.endsWith(".md")) return;
		event.preventDefault();
		const result = await action.run((ctx) => list.list({}, ctx));
		const mine =
			result.kind === "done"
				? result.value.notes.filter((each) => each.vault === vault.at.vault).map((each) => each.note)
				: [];
		location.href = inMarkup(resolved(mine, note) ?? direct);
	};
	return (
		<a className={styles.link} data-notes-link={note} href={inMarkup(direct)} onClick={open}>
			{props.children}
		</a>
	);
}
const COMPONENTS = { link: NoteLink };

type Choosing = ReturnType<typeof useChoosing>;

/** The sheet in which another note is chosen; `open` only for who may. */
function useChoosing(edit: Held["can"]["edit"], at: NoteAt | undefined, workspace: Workspace) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const action = useAction(edit);
	return {
		open: edit === undefined ? undefined : () => sheet.open(PICKER),
		sheet:
			edit !== undefined && sheet.isOpen(PICKER) ? (
				<SheetFrame onClose={sheet.close} title={t("choose")}>
					<NotePick
						blocked={action.pending}
						chosen={at}
						onPick={async (next) => {
							if ((await action.run((ctx) => edit.set(next, ctx))).kind === "done") sheet.close();
						}}
						workspace={workspace}
					/>
					<ErrorLine text={action.error} />
				</SheetFrame>
			) : null,
	};
}

/** In Settings: which note it is, and another. */
export function NoteSettings({ held, readOnly, workspace }: ThingSettingsProps<typeof NoteKind>) {
	const { t } = useMessages(messages);
	const at = useWatch(held.can.read?.at) ?? undefined;
	const choose = useChoosing(readOnly ? undefined : held.can.edit, at, workspace);
	if (at === undefined) return null;
	return (
		<>
			<RowList>
				<ValueRow
					data={{ "data-notes-which": "" }}
					Icon={MenuBookIcon}
					label={t("kindTitle")}
					value={at.note.replace(/\.md$/, "")}
					{...(choose.open === undefined ? {} : { onChoose: choose.open })}
				/>
			</RowList>
			{choose.sheet}
		</>
	);
}
