// The plugin's words.
import { alfredPlugin } from "./plugin.ts";

export const messages = alfredPlugin.messages({
	en: {
		alfred: "Alfred",
		open: "Ask Alfred",
		close: "Close",
		whole: "Open as a page",
		memory: "What he remembers",
		noModel: "Choose a model for new sessions first.",
		ownerOnly: "Alfred serves the owner of this Pi.",
		tickRead: "Read what the person looks at",
		tickShow: "Show him what they look at",
		mayI: "Alfred asks before he does this",
	},
});
