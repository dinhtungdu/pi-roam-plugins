import { pageBarPlugin } from "./plugin.ts";

export const messages = pageBarPlugin.messages({
	en: {
		copy: "Copy text",
		copied: "Copied",
		download: "Download",
		more: "More",
		link: "Copy link",
		share: "Share",
		notNow: "That didn't work. Try again.",
	},
	de: {
		copy: "Text kopieren",
		copied: "Kopiert",
		download: "Herunterladen",
		more: "Mehr",
		link: "Link kopieren",
		share: "Teilen",
		notNow: "Das ging nicht. Versuch es noch einmal.",
	},
});
