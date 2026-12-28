// The button in the message box's row. Before a session: whether the next one here starts in an orb. In a session that has
// one: how it is, and the way to it at Amp. Nothing in any other session.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	CloudIcon,
	ComputerIcon,
	ErrorLine,
	OpenInNewIcon,
	RowList,
	RowNote,
	RowSheet,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import styles from "./button.module.css";
import { type Now, SessionOrb, Start } from "./contract.ts";
import { messages } from "./messages.ts";

export function OrbButton({ where: { workspace, session } }: ComposerButtonProps) {
	return session === undefined ? (
		<StartSwitch key={workspace} workspace={workspace} />
	) : (
		<InSession key={session} session={session} />
	);
}

const START = ["offered", "on"] as const;

function StartSwitch({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(Start, { workspace }, START);
	const start = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(start?.plain);
	if (start?.data.offered !== true) return null;
	const { on } = start.data;
	return (
		<>
			<Button
				aria-pressed={on}
				className={styles.button}
				data-tung-orb-start={on ? "on" : "off"}
				density="compact"
				hierarchy="tertiary"
				iconStart={<CloudIcon />}
				onClick={() => void action.run((ctx) => start.plain.turn({ on: !on }, ctx))}
				title={t(on ? "on" : "off")}
			>
				<span className={styles.name}>{t("orb")}</span>
			</Button>
			<ErrorLine text={action.error} />
		</>
	);
}

const NOW = ["now"] as const;

function InSession({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(SessionOrb, { session }, NOW);
	const now = hold.kind === "ready" ? hold.held.data.now : null;
	const orb = hold.kind === "ready" ? hold.held.plain : undefined;
	const leaving = useAction(orb);
	const [open, setOpen] = useState(false);
	if (now === null || now === undefined || orb === undefined) return null;
	const name = t(now.step === "ready" ? "orb" : now.step);
	return (
		<>
			<Button
				aria-haspopup="dialog"
				aria-label={name}
				className={`${styles.button} ${styles.mark}`}
				data-tung-orb={now.step}
				data-tung-orb-wrong={now.problem === "" ? undefined : ""}
				density="compact"
				hierarchy="tertiary"
				iconStart={<CloudIcon />}
				onClick={() => setOpen(true)}
				title={name}
			>
				<span className={styles.name}>{name}</span>
			</Button>
			{!open ? null : (
				<OrbSheet
					error={leaving.error}
					leave={() => void leaving.run((ctx) => orb.leave({}, ctx))}
					now={now}
					onClose={() => setOpen(false)}
					title={name}
				/>
			)}
		</>
	);
}

function OrbSheet({
	now,
	title,
	error,
	leave,
	onClose,
}: {
	readonly now: Now;
	readonly title: string;
	readonly error: string | undefined;
	readonly leave: () => void;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const { step, problem, page } = now;
	return (
		<RowSheet
			data={{ "data-tung-orb-sheet": step }}
			Icon={CloudIcon}
			line={undefined}
			onClose={onClose}
			title={title}
		>
			{() => (
				<>
					<RowNote>
						{step === "failed" || step === "left"
							? t(`${step}Text`, problem)
							: t(step === "starting" ? "startsText" : "works")}
					</RowNote>
					{step !== "ready" ? null : (
						<>
							{problem === "" ? null : (
								<RowNote>{t("noCode", problem === "none" ? t("noOrigin") : problem)}</RowNote>
							)}
							<RowNote>{t("keep")}</RowNote>
						</>
					)}
					<ErrorLine text={error} />
					{page === "" && step !== "failed" ? null : (
						<RowList>
							{step === "failed" ? (
								<ActionRow
									data={{ "data-tung-orb-leave": "" }}
									Icon={ComputerIcon}
									label={t("leave")}
									onChoose={leave}
								/>
							) : null}
							{page === "" ? null : <ActionRow href={page} Icon={OpenInNewIcon} label={t("open")} />}
						</RowList>
					)}
				</>
			)}
		</RowSheet>
	);
}
