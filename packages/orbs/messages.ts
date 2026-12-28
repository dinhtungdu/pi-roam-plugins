// What people read of this plugin.
import { orbsPlugin } from "./plugin.ts";

const en = {
	orb: "Orb",
	starting: "Starting orb…",
	failed: "No orb",
	off: "Start the next session in a fresh Amp orb",
	on: "The next session starts in a fresh Amp orb",
	works: "This session's commands, files and terminals are in an Amp orb. It pauses by itself about 20 minutes after the last work, and wakes with the next.",
	startsText:
		"Amp is starting an orb for this session. The agent begins as soon as it is up, usually in about a minute.",
	failedText: (why: string) => `The orb didn't start, so this session has nowhere to work: ${why}`,
	leftText: (why: string) => `This session works on this Mac, as its orb didn't start: ${why}`,
	left: "No orb",
	leave: "Work on this Mac instead",
	noCode: (why: string) => `The project isn't in the orb: ${why}`,
	noOrigin: "it has no address to clone from. The orb's folder is empty.",
	keep: "Push what you want to keep: Amp deletes an orb nobody used for 30 days.",
	open: "Open in Amp",
	notYours: "Only someone who may start sessions here can use an orb.",
};
export const messages = orbsPlugin.messages({ en });
