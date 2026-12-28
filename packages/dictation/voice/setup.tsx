// The first hold, before voice mode is set up: what is downloaded, where it stays and what the voices' licence asks, with
// the button that accepts it. Only a person's press does. Then how far it is; voice mode begins by itself once it is
// ready, with this closed too. After Mario Zechner's voice mode (voice-setup.tsx).
import { Button, Link, Meter, Text } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import type { Voice } from "./use-voice.ts";
import styles from "./voice.module.css";

const LICENCE = "https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE";

export function SetupSheet({ voice, close }: { readonly voice: Voice; readonly close: () => void }) {
	const { t } = useMessages(messages);
	const { state, percent, problem } = voice.setup;
	const act = (words: string, does: () => void) => (
		<Button data-studio-ends="" data-tung-voice-accept="" hierarchy="primary" onClick={does}>
			{words}
		</Button>
	);
	return (
		<SheetFrame onClose={close} title={t("voiceMode")}>
			<div className={styles.terms} data-tung-voice-setup={state}>
				{state === "unasked" ? (
					<>
						<Text>{t("setupWhat")}</Text>
						<Text>{t("setupLicence")}</Text>
						<ul>
							{t("setupRestrictions")
								.split("\n")
								.map((line) => (
									<li key={line}>{line}</li>
								))}
						</ul>
						<Link href={LICENCE} rel="noopener noreferrer" target="_blank">
							{t("setupFullLicence")}
						</Link>
						{act(t("setupAccept"), voice.accept)}
					</>
				) : state === "failed" ? (
					<>
						<ErrorLine text={problem ?? ""} />
						{act(t("again"), voice.accept)}
					</>
				) : (
					<>
						{state === "downloading" ? (
							<Meter.Root aria-label={t("setupDownloading", percent)} value={percent}>
								<Meter.Track>
									<Meter.Indicator />
								</Meter.Track>
							</Meter.Root>
						) : null}
						<Text aria-live="polite">
							{state === "downloading" ? t("setupDownloading", percent) : t("setupStarting")}
						</Text>
						<Text>{t("setupThen")}</Text>
					</>
				)}
			</div>
		</SheetFrame>
	);
}
