// What voice mode has to say in words, over the field: how far its set-up is where somebody waits for it, and what is wrong
// while it is. That it works is seen in the waveform.
import { createPortal, ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { RefObject } from "react";
import styles from "../dictate.module.css";
import { messages } from "../messages.ts";
import { usePlace } from "../sent.tsx";
import type { Voice } from "./use-voice.ts";
import { WaveIcon } from "./wave-button.tsx";

export function VoiceLine({ near, voice }: { readonly near: RefObject<HTMLElement | null>; readonly voice: Voice }) {
	const { t } = useMessages(messages);
	const { state, percent } = voice.setup;
	const error = voice.engine.error;
	const waits = voice.waits && (state === "downloading" || state === "starting");
	const place = usePlace(near, waits || error !== undefined);
	if (place === undefined) return null;
	return createPortal(
		error !== undefined ? (
			<div className={styles.why} data-tung-voice-line="error">
				<ErrorLine text={error} />
			</div>
		) : (
			<div className={styles.line} data-tung-voice-line="setup">
				<WaveIcon />
				<output>{state === "downloading" ? t("setupDownloading", percent) : t("setupStarting")}</output>
			</div>
		),
		place,
	);
}
