// The plugin's words.
import { alfredPlugin } from "./plugin.ts";

export const messages = alfredPlugin.messages({
	en: {
		alfred: "Alfred",
		open: "Ask Alfred",
		close: "Close",
		whole: "Open as a page",
		memory: "What he remembers",
		morning: "Good morning.",
		afternoon: "Good afternoon.",
		evening: "Good evening.",
		night: "Dozing. Do wake me.",
		stumbled: "I stumbled. Have a look?",
		asks: "A word, please. I need your yes.",
		looks: "Looking into it",
		reading: (what: string) => `Reading ${what}`,
		editing: (what: string) => `Writing ${what}`,
		running: "Seeing to it",
		using: (what: string) => `Using ${what}`,
		noModel: "Choose a model for new sessions first.",
		ownerOnly: "Alfred serves the owner of this Pi.",
		tickRead: "Read what the person looks at",
		tickShow: "Show him what they look at",
		mayI: "Alfred asks before he does this",
	},
});
