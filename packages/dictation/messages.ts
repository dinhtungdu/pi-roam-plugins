// The texts people read.
import { dictationPlugin } from "./plugin.ts";

export const messages = dictationPlugin.messages({
	en: {
		dictate: "Dictate",
		dictateOrTalk: "Dictate. Hold for voice mode",
		discard: "Discard",
		stop: "Stop and review",
		send: "Send",
		recording: "Listening",
		asking: "Allow the microphone",
		// One line of the row, also on the smallest phone.
		quiet: "Paused, mic in use",
		unheard: "Can't hear you yet",
		left: "Recorded",
		add: "Add",
		discarded: "Discarded",
		undo: "Undo",
		close: "Close",
		writing: "Writing it down…",
		writingToSend: "Sending, stay here…",
		// What stands in the chat until the message does.
		sending: "Writing down…",
		here: "Not sent yet: keep this page open",
		// Why one that was sent came back.
		notHeard: "Not sent: nothing was heard",
		notSetup: (missing: string) => `Not sent: ${missing} isn't installed where Pi runs.`,
		notBroken: "Not sent: couldn't turn it into text.",
		notCut: "Not sent: part of it is missing.",
		notClosed: "Not sent: you can't write here any more.",
		notUnsent: "Not sent: Pi didn't accept it.",
		again: "Try again",
		nothing: "Nothing was heard",
		blocked: "Blocked. Allow the microphone in the browser.",
		noMicrophone: "No microphone found",
		insecure: "The microphone needs an https address",
		setup: (missing: string) => `${missing} isn't installed where Pi runs.`,
		gone: "The recording is gone",
		broken: "Couldn't turn it into text.",
		kept: "Your recording is saved.",
		// Voice mode: what it is at, and what a press does then.
		voiceMode: "Voice mode",
		connecting: "Connecting",
		listening: "Listening",
		hearing: "Hearing you",
		thinking: "Working",
		working: "Working",
		preparing: "About to speak",
		speaking: "Speaking",
		voiceEnd: "End voice mode",
		voiceQuiet: "Stop reading",
		voiceTrouble: "Not working",
		voiceBack: (name: string) => `Back to ${name}`,
		// Hold where voice mode is on elsewhere: it is in one place at a time.
		voiceElsewhere: (name: string) => `Voice mode is on with ${name}. End it there first.`,
		voiceElsewhereNameless: "Voice mode is on in another chat. End it there first.",
		// Its first time.
		setupWhat: "This downloads 1.1 GB, once. What you say stays on Pi's machine.",
		setupLicence:
			"The voices are Supertonic 3 by Supertone (OpenRAIL-M licence). Among other rules, nobody on this Pi may use them to:",
		// One use a line.
		setupRestrictions: [
			"break the law, or harm, exploit or harass anyone",
			"spread falsehoods, or imitate a person without their consent",
			"publish speech without saying that a machine made it",
			"give medical advice or interpret medical results",
			"discriminate, decide about people's rights, or serve justice, police, immigration or asylum work",
		].join("\n"),
		setupFullLicence: "Read the licence",
		setupAccept: "Accept and set up",
		setupStarting: "Starting…",
		setupDownloading: (percent: number) => `Downloading… ${percent}%`,
		setupThen: "Voice mode starts here when it is ready. You can close this.",
		// Its settings.
		voiceHow: "Hold the microphone in a chat to talk. Press the waveform to end.",
		voice: "Voice",
		woman: (number: string) => `Woman ${number}`,
		man: (number: string) => `Man ${number}`,
		speed: "Speed",
		pause: "Pause before sending",
		pauseHint: "Shorter is faster, but may cut you off.",
	},
});
