import { linksPlugin } from "./plugin.ts";

export const messages = linksPlugin.messages({
	en: {
		public: "Anyone with the link can view",
		off: "No sign-in needed",
		on: "They see the newest version, but no comments",
		copy: "Copy public link",
		copied: "Copied",
		open: "Open as they see it",
	},
	de: {
		public: "Jeder mit dem Link kann es ansehen",
		off: "Ohne Anmeldung",
		on: "Zu sehen ist die neueste Version, ohne Kommentare",
		copy: "Öffentlichen Link kopieren",
		copied: "Kopiert",
		open: "So öffnen, wie andere es sehen",
	},
});
