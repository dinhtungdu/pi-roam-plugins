// The plugin's words. What an assistant says himself is in his own file (`alfred.ts`).
import { assistantsPlugin } from "./plugin.ts";

export const messages = assistantsPlugin.messages({
	en: {
		mentioned: "Assistants",
		screen: "Screen",
		ask: "Ask your assistant",
		open: (name: string) => `Ask ${name}`,
		close: "Close",
		whole: "Expand",
		smaller: "Make smaller",
		memory: "Memory",
		permissions: "Model and permissions",
		hint: (name: string) => `${name}'s model, and what he may do`,
		beyond: "In browsers and other apps, this is a request, not a block.",
		read: "Read other sessions",
		work: "Give sessions work",
		write: "Write in other sessions",
		settings: "Change settings",
		delete: "Delete things",
		people: "Write to other people",
		free: "Free",
		ask1: "Ask me",
		never: "Never",
		caring: (count: number) => (count === 1 ? "Looking after 1 session" : `Looking after ${count} sessions`),
		reading: (what: string) => `Reading ${what}`,
		editing: (what: string) => `Writing ${what}`,
		using: (what: string) => `Using ${what}`,
		noModel: "Choose a model for new sessions first.",
		ownerOnly: "Only the owner of this Pi can use assistants.",
		mayI: "May I?",
	},
});
