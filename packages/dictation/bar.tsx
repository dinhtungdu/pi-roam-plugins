// The recording's row: how loud it is and how long, a way to drop it at one end and, at the other, the press that puts the
// words into the message and, where Send always is, the one that sends them. What went wrong stands in it as well, and
// what was said then is kept.
import { Button, IconButton } from "@earendil-works/elanor-react";
import { ArrowUpwardIcon, CloseIcon, ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useSyncExternalStore } from "react";
import styles from "./dictate.module.css";
import { StopIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import type { Recording, State } from "./recorder.ts";
import { clock, Wave } from "./wave.tsx";

export function Bar({
	recording,
	discard,
	close,
	use,
	send,
	start,
}: {
	readonly recording: Recording;
	/** Nobody wants it. */
	readonly discard: () => void;
	/** Read what went wrong. */
	readonly close: () => void;
	readonly use: () => Promise<void>;
	/** None where what is said is only written down. */
	readonly send?: () => void;
	readonly start: () => void;
}) {
	const { t } = useMessages(messages);
	const state = useSyncExternalStore(recording.subscribe, recording.read);
	const next = useRef<HTMLButtonElement>(null);
	const { kind } = state;
	// Enter sends it, wherever there is an Enter; a phone's keyboard stays as it is.
	useEffect(() => {
		if ((kind === "recording" || kind === "failed") && matchMedia("(pointer: fine)").matches) next.current?.focus();
	}, [kind]);
	const failed = state.kind === "failed" ? state : undefined;
	const away = failed === undefined ? t("discard") : t("close");
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: keeps Escape, which stops a working agent, from the field around it.
		<div
			className={failed === undefined ? styles.bar : `${styles.bar} ${styles.wrong}`}
			data-studio-rests="row"
			data-tung-dictating={kind}
			onKeyDown={(event) => event.key === "Escape" && event.stopPropagation()}
		>
			<IconButton
				aria-label={away}
				data-tung-dictation="discard"
				density="default"
				hierarchy="tertiary"
				onClick={failed === undefined ? discard : close}
				title={away}
			>
				<CloseIcon />
			</IconButton>
			{failed === undefined ? (
				<Heard recording={recording} state={state} />
			) : (
				<div className={styles.words}>
					<Wrong failed={failed} />
				</div>
			)}
			{failed === undefined ? (
				<>
					<IconButton
						aria-label={t("stop")}
						className={styles.stop}
						data-tung-dictation="use"
						density="default"
						disabled={kind !== "recording"}
						hierarchy="secondary"
						onClick={() => void use()}
						ref={send === undefined ? next : undefined}
						title={t("stop")}
					>
						<StopIcon />
					</IconButton>
					{send === undefined ? null : (
						<IconButton
							aria-label={t("send")}
							className={styles.send}
							data-tung-dictation="send"
							density="default"
							disabled={kind !== "recording"}
							hierarchy="primary"
							onClick={send}
							ref={next}
							title={t("send")}
						>
							<ArrowUpwardIcon />
						</IconButton>
					)}
				</>
			) : failed.why === "insecure" || failed.why === "gone" ? null : (
				<Button
					className={styles.again}
					data-tung-dictation="use"
					density="compact"
					hierarchy="secondary"
					onClick={() => (failed.kept ? void use() : start())}
					ref={next}
				>
					{t("again")}
				</Button>
			)}
		</div>
	);
}

function Wrong({ failed: { why, missing = "", kept } }: { readonly failed: Extract<State, { kind: "failed" }> }) {
	const { t } = useMessages(messages);
	const said = why === "setup" ? t("setup", missing) : t(why);
	return <ErrorLine text={kept ? `${said} ${t("kept")}` : said} />;
}

/** What it hears, or in words why it doesn't; and for how long it has. */
function Heard({ recording, state }: { readonly recording: Recording; readonly state: State }) {
	const { t } = useMessages(messages);
	if (state.kind === "recording" && !state.quiet) return <Wave recording={recording} />;
	return (
		<>
			<output className={styles.words} data-busy={state.kind === "writing" ? "" : undefined}>
				{t(
					state.kind === "asking"
						? "asking"
						: state.kind !== "writing"
							? "quiet"
							: state.sends
								? "writingToSend"
								: "writing",
				)}
			</output>
			{state.kind === "asking" ? null : <span className={styles.time}>{clock(recording.seconds)}</span>}
		</>
	);
}
