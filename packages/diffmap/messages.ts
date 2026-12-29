// The texts people read.
import { diffmapPlugin } from "./plugin.ts";

export const messages = diffmapPlugin.messages({
	en: {
		title: "Diff map",
		empty: "Ask the agent to draw a map of this change, and it shows here.",
		drawOne: "Draw a map",
		/** The message the button sends. */
		drawAsk: "Draw a diff map of this change.",
		redraw: "Draw again",
		redrawAsk: "Draw the diff map again: the change moved on.",
		map: "Map",
		flows: "Flows",
		notes: "Notes",
		/** Added and removed lines, files, and what it is compared with. */
		files: (count: number) => (count === 1 ? "1 file" : `${count.toLocaleString()} files`),
		since: (base: string) => `since ${base}`,
		back: "Back",
		next: "Next",
		done: "Done",
		step: (at: number, of: number) => `${at} of ${of}`,
		from: "From",
		to: "To",
		code: "Code",
		noPatch: "Too large or binary to show.",
		askAbout: (about: string) => `Ask about ${about}`,
		askPlaceholder: "Ask or leave a note",
		ask: "Ask",
		cancel: "Cancel",
		remove: "Remove",
		waiting: "The agent will answer here.",
		noNotes: "Press a part or a line to ask about it. Your notes and the agent's answers gather here.",
		noFlows: "This map has no flows.",
		walkThrough: "Walk through it",
		openCode: "Open its code",
		wholeMap: "the whole change",
	},
});
