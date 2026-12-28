// What people read of this plugin.
import { orbsPlugin } from "./plugin.ts";

const en = {
	orb: "Orb",
	starting: "Starting Orb…",
	failed: "No Orb",
	works: "This session's commands, files and terminals are in an Amp Orb. It pauses by itself about 20 minutes after the last work, and wakes with the next.",
	startsText:
		"Amp is starting an Orb for this session. The agent begins as soon as it is up, usually in about a minute.",
	failedText: (why: string) => `The Orb didn't start, so this session has nowhere to work: ${why}`,
	leftText: (why: string) => `This session works on this Mac, as its Orb didn't start: ${why}`,
	left: "No Orb",
	leave: "Work on this Mac instead",
	noCode: (why: string) => `The project isn't in the Orb: ${why}`,
	noSetup: (why: string) => `The project is there, but its setup script (.agents/setup) failed: ${why}`,
	noOrigin: "it has no address to clone from. The Orb's folder is empty.",
	keep: "Push what you want to keep: Amp deletes an Orb nobody used for 30 days.",
	open: "Open in Amp",
	size: "Size of new Orbs",
	sizeName: (cpus: number, memory: number) => `${cpus} ${cpus === 1 ? "CPU" : "CPUs"}, ${memory} GB`,
	sizePrice: (size: string, price: string) => `${size}, ${price} an hour at list price`,
	sizeNext: "Size of this Orb",
	sizeNextNote:
		"For the session you are about to start. The one after it has your usual size again, which is in Amp Orb's Settings.",
	sizeNote: "Every new session in Amp Orb gets an Orb of this size. Larger ones use up your Amp plan faster.",
	notYours: "Only someone who may start sessions here can use an Orb.",
};
export const messages = orbsPlugin.messages({ en });
