// What people read of this plugin.
import { orbsPlugin } from "./plugin.ts";

const en = {
	orb: "Orb",
	starting: "Starting Orb…",
	failed: "No Orb",
	left: "No Orb",
	works: "This session runs in an Amp Orb. It sleeps after 20 idle minutes and wakes when needed.",
	startsText: "Starting the Orb. This takes about a minute.",
	failedText: (why: string) => `The Orb didn't start: ${why}`,
	leftText: (why: string) => `Running on this Mac. The Orb didn't start: ${why}`,
	leave: "Use this Mac instead",
	noCode: (why: string) => `The project wasn't cloned: ${why}`,
	noSetup: (why: string) => `.agents/setup failed: ${why}`,
	noOrigin: "it has no git origin.",
	keep: "Push your work. Amp deletes an Orb after 30 unused days.",
	open: "Open in Amp",
	size: "Default size",
	sizeName: (cpus: number, memory: number) => `${cpus} ${cpus === 1 ? "CPU" : "CPUs"}, ${memory} GB`,
	sizePrice: (size: string, price: string) => `${size}, ${price}/hour`,
	sizeNext: "Orb size",
	notYours: "You can't use Orbs here.",
	newEach: "New for each session",
	placeDefault: (folderHeading: string) => folderHeading.replace(/ folder$/, " default"),
};
export const messages = orbsPlugin.messages({ en });
