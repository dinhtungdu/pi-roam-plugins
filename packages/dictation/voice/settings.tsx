// How voice mode sounds and how long it waits, in a person's Preferences: the same on all their devices.
import { Stack, Text } from "@earendil-works/elanor-react";
import {
	CheckIcon,
	ChoiceRow,
	ErrorLine,
	PickRow,
	RowList,
	SheetFrame,
	useAction,
	useMessages,
	useSheet,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { messages } from "../messages.ts";
import { signedIn } from "../recorder.ts";
import { PAUSES, PausePreference, SAMPLE_PATH, SPEEDS, SpeedPreference, VOICES, VoicePreference } from "./names.ts";

const SHEET = "tung.dictation.voices";

let playing: AudioContext | undefined;
const hush = () => {
	void playing?.close().catch(() => {});
	playing = undefined;
};
/** In the press itself, so the browser lets it sound. */
async function play(voice: string, speed: number): Promise<void> {
	hush();
	const sound = new AudioContext();
	playing = sound;
	const answer = await fetch(`${SAMPLE_PATH}?voice=${voice}&speed=${speed}`, { headers: signedIn() });
	// Before voice mode is set up there is none to hear.
	if (!answer.ok) return;
	const buffer = await sound.decodeAudioData(await answer.arrayBuffer());
	if (playing !== sound) return;
	const source = new AudioBufferSourceNode(sound, { buffer });
	source.connect(sound.destination);
	source.start();
}

export function VoiceSettings() {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const { overlap, error } = useAction();
	const [voice, setVoice] = usePreference(VoicePreference);
	const [speed, setSpeed] = usePreference(SpeedPreference);
	const [pause, setPause] = usePreference(PausePreference);
	const nameOf = (id: string) => t(id.startsWith("F") ? "woman" : "man", id.slice(1));
	const hear = (id: string, at: number) => void play(id, at).catch(() => {});
	return (
		<Stack data-tung-voice-settings="" gap="medium">
			<Text>{t("voiceHow")}</Text>
			<RowList>
				<ValueRow label={t("voice")} onChoose={() => sheet.open(SHEET)} value={nameOf(voice)} />
				<PickRow
					label={t("speed")}
					onPick={(next) => {
						void overlap((ctx) => setSpeed(Number(next), ctx));
						hear(voice, Number(next));
					}}
					options={SPEEDS.map((each) => ({ value: String(each), label: `${each}×` }))}
					value={String(speed)}
				/>
				<PickRow
					description={t("pauseHint")}
					label={t("pause")}
					onPick={(next) => void overlap((ctx) => setPause(Number(next), ctx))}
					options={PAUSES.map((each) => ({ value: String(each), label: `${each} s` }))}
					value={String(pause)}
				/>
			</RowList>
			<ErrorLine text={error} />
			{sheet.isOpen(SHEET) ? (
				<SheetFrame
					onClose={() => {
						hush();
						sheet.close();
					}}
					title={t("voice")}
				>
					<RowList>
						{VOICES.map((each) => (
							<ChoiceRow
								current={each === voice}
								end={each === voice ? <CheckIcon /> : null}
								Icon={undefined}
								key={each}
								name={nameOf(each)}
								onChoose={() => {
									void overlap((ctx) => setVoice(each, ctx));
									hear(each, speed);
								}}
							/>
						))}
					</RowList>
				</SheetFrame>
			) : null}
		</Stack>
	);
}
