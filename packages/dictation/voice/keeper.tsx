// The page's voice conversation, run here whatever is shown (`talking.ts`), and while no message box of its own is on the
// page, a pill at the top that says it is on and with whom: a press goes back there, the cross ends it. In the page's bar,
// so it covers neither the message box nor the bottom bar.
import { CloseIcon, navigate, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { messages } from "../messages.ts";
import styles from "./keeper.module.css";
import { endTalk, showVoice, type Talk, useBoxShown, useTalk } from "./talking.ts";
import { useVoice } from "./use-voice.ts";
import { WaveIcon } from "./wave-button.tsx";

const INFO = ["info"] as const;

export function VoiceKeeper() {
	const talk = useTalk();
	return talk === undefined ? null : <Keep key={talk.key} talk={talk} />;
}

function Keep({ talk }: { readonly talk: Talk }) {
	const voice = useVoice(talk.session, talk.conversation);
	useLayoutEffect(() => showVoice(talk.key, voice));
	const shown = useBoxShown(talk.key);
	const held = useWorkspace(talk.session, INFO);
	const { t } = useMessages(messages);
	if (shown) return null;
	const name = held.kind === "ready" ? held.held.data.info.name : "";
	// Until its conversation is known, or where it can't be talked in any more: then the cross is the way out.
	const { phase, error } = voice?.engine ?? { phase: "off", error: undefined };
	const state =
		error !== undefined ? t("voiceTrouble") : t(phase === "off" || phase === "error" ? "connecting" : phase);
	return (
		<div className={styles.place}>
			<div className={styles.pill} data-tung-voice-pill={phase}>
				<button
					className={styles.back}
					onClick={() => navigate(`/at/w/${encodeURIComponent(talk.session)}`)}
					title={t("voiceBack", name)}
					type="button"
				>
					<WaveIcon />
					<span className={styles.name}>{name || t("voiceMode")}</span>
					<span className={styles.state}>{state}</span>
				</button>
				<button
					aria-label={t("voiceEnd")}
					className={styles.end}
					onClick={endTalk}
					title={t("voiceEnd")}
					type="button"
				>
					<CloseIcon />
				</button>
			</div>
		</div>
	);
}
