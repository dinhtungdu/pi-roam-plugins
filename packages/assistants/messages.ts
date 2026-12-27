// The plugin's words. What an assistant says himself is in his own file (`alfred.ts`).
import { assistantsPlugin } from "./plugin.ts";

export const messages = assistantsPlugin.messages({
	en: {
		ask: "Ask your assistant",
		open: (name: string) => `Ask ${name}`,
		close: "Close",
		whole: "Open as a page",
		memory: "Memory",
		permissions: "Permissions",
		hint: (name: string) => `What ${name} may do by himself`,
		beyond: "In your browser and other apps he can only be told this, not stopped.",
		work: "Give sessions work",
		write: "Write in other sessions",
		settings: "Change settings",
		delete: "Delete something",
		people: "Write to other people",
		free: "Free",
		ask1: "Ask me",
		never: "Never",
		caring: (count: number) => (count === 1 ? "Looking after 1 session" : `Looking after ${count} sessions`),
		reading: (what: string) => `Reading ${what}`,
		editing: (what: string) => `Writing ${what}`,
		using: (what: string) => `Using ${what}`,
		noModel: "Choose a model for new sessions first.",
		ownerOnly: "Assistants serve the owner of this Pi.",
		mayI: "May I?",
	},
});
