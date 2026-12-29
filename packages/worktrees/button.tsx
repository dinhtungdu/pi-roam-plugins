// The button in the message box's row. Before a session: whether new ones here start in a worktree. In a session: its
// worktree's name, or the way into one. Nothing where there is no repository.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	CallSplitIcon,
	Components,
	ErrorLine,
	useAction,
	useHeld,
	useMessages,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, type ReactNode, useEffect, useEffectEvent, useMemo, useState } from "react";
import styles from "./button.module.css";
import { type Look, Start, Worktree } from "./contract.ts";
import { messages } from "./messages.ts";
import { MoveSheet, TreeSheet } from "./sheet.tsx";
import { START_AWAY, type StartAwayProps } from "./start-away.ts";
import { useSettings } from "./use-settings.ts";

export function WorktreeButton({ where }: ComposerButtonProps) {
	const { workspace, session, conversation } = where;
	if (session === undefined)
		return (
			<UnlessAway workspace={workspace}>
				<StartSwitch key={workspace} workspace={workspace} />
			</UnlessAway>
		);
	return conversation === undefined ? null : <MainOnly conversation={conversation} key={session} session={session} />;
}

/** Nothing while another plugin says what is picked on the start page gets no copy (`start-away.ts`). */
function UnlessAway({ workspace, children }: { readonly workspace: WorkspaceId; readonly children: ReactNode }) {
	const registered = useRegistry(Components);
	const sayers = useMemo(
		() =>
			[...(registered ?? [])].flatMap(([name, { value }]) =>
				name.startsWith(START_AWAY) ? [value.component as unknown as ComponentType<StartAwayProps>] : [],
			),
		[registered],
	);
	return sayers.reduceRight<ReactNode>(
		(inner, Sayer, index) => (
			// biome-ignore lint/suspicious/noArrayIndexKey: the registry's order is stable
			<Sayer key={index} workspace={workspace}>
				{(away) => (away ? null : inner)}
			</Sayer>
		),
		children,
	);
}

type InSession = { readonly session: SessionId; readonly conversation: ConversationKey };

/** The copy is the main conversation's: under a subagent's messages its sheet would speak to the subagent. */
function MainOnly({ session, conversation }: InSession) {
	const now = useMainConversation(session);
	return now.kind === "ready" && now.main === conversation ? (
		<SessionButton conversation={conversation} session={session} />
	) : null;
}

const NONE = [] as const;

function StartSwitch({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(Start, { workspace }, NONE);
	const start = hold.kind === "ready" ? hold.held.plain : undefined;
	const chosen = useSettings(workspace);
	const [offered, setOffered] = useState(false);
	const looking = useAction(start);
	const look = useEffectEvent(async () => {
		// The answer also gets the next worktree ready, while the person writes.
		const done = await looking.overlap((ctx) => start!.look({}, ctx));
		if (done.kind === "done") setOffered(done.value.repository);
	});
	const ready = start !== undefined;
	useEffect(() => {
		if (ready) void look();
	}, [ready]);
	if (!offered || chosen?.change === undefined) return null;
	const { change, error, pending } = chosen;
	const { on } = chosen.settings;
	return (
		<>
			<Button
				aria-pressed={on}
				className={styles.button}
				data-tung-worktree-start={on ? "on" : "off"}
				density="compact"
				hierarchy="tertiary"
				iconStart={<CallSplitIcon />}
				onClick={async () => {
					if (!pending && (await change({ on: !on }))) await look();
				}}
				title={t(on ? "startOn" : "startOff")}
			>
				<span className={styles.name}>{t("worktree")}</span>
			</Button>
			<ErrorLine text={error} />
		</>
	);
}

const NOW = ["now"] as const;

function SessionButton({ session, conversation }: InSession) {
	const { t } = useMessages(messages);
	const hold = useHeld(Worktree, { session }, NOW);
	const tree = hold.kind === "ready" ? hold.held.plain : undefined;
	const now = hold.kind === "ready" ? (hold.held.data.now ?? null) : undefined;
	const [open, setOpen] = useState(false);
	const [seen, setSeen] = useState<Look>();
	const looking = useAction(tree);
	const look = useEffectEvent(async () => {
		const done = await looking.overlap((ctx) => tree!.look({}, ctx));
		if (done.kind === "done") setSeen(done.value);
	});
	const name = now?.name ?? "";
	const known = tree !== undefined && now !== undefined;
	// Asked again when the session moves in or out of a worktree, and each time the sheet opens.
	useEffect(() => {
		if (known && (name === "" || open)) void look();
	}, [known, name, open]);
	if (tree === undefined || now === undefined) return null;
	if (name === "" && seen?.repository !== true) return null;
	const close = () => setOpen(false);
	const wrong = name === "" && now !== null;
	return (
		<>
			<Button
				aria-haspopup="dialog"
				aria-label={wrong ? t("failed") : name === "" ? t("move") : `${t("worktree")}: ${name}`}
				className={`${styles.button} ${styles.mark}`}
				data-tung-worktree={name}
				data-tung-worktree-wrong={wrong ? "" : undefined}
				density="compact"
				hierarchy="tertiary"
				iconStart={<CallSplitIcon />}
				onClick={() => setOpen(true)}
				title={name === "" ? t("move") : t("line", now?.branch ?? "", now?.base ?? "")}
			>
				{name === "" && !wrong ? null : <span className={styles.name}>{wrong ? t("failed") : name}</span>}
			</Button>
			{!open ? null : now === null || name === "" ? (
				<MoveSheet onClose={close} problem={now?.problem ?? ""} tree={tree} />
			) : (
				<TreeSheet
					again={look}
					conversation={conversation}
					look={seen}
					now={now}
					onClose={close}
					session={session}
					tree={tree}
					why={looking.error}
				/>
			)}
		</>
	);
}
