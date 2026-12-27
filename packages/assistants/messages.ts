// The plugin's words. What an assistant says himself is in his own file (`alfred.ts`).
import { assistantsPlugin } from "./plugin.ts";

export const messages = assistantsPlugin.messages({
	en: {
		assistant: "Assistant",
		ask: "Ask your assistant",
		open: (name: string) => `Ask ${name}`,
		close: "Close",
		whole: "Open as a page",
		memory: "Memory",
		reading: (what: string) => `Reading ${what}`,
		editing: (what: string) => `Writing ${what}`,
		using: (what: string) => `Using ${what}`,
		noModel: "Choose a model for new sessions first.",
		ownerOnly: "Assistants serve the owner of this Pi.",
		tickRead: "Read what the person looks at",
		tickShow: "Show what they look at",
		mayI: "May I?",
	},
});
