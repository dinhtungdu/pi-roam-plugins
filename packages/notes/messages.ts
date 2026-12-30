import { notesPlugin } from "./plugin.ts";

export const messages = notesPlugin.messages({
	en: {
		kindTitle: "Note",
		tickRead: "Read",
		tickEdit: "Change",
		find: "Find a note",
		none: "No note found",
		noVault: "No Obsidian vault on this device",
		pickOne: "Choose a note",
		edit: "Edit in Obsidian",
		choose: "Choose another note",
		gone: (name: string) => `Can’t find “${name}”. It may have been renamed or moved.`,
		tooLarge: "This note is too large to show.",
		needsUse: "You need access to this machine to choose a note.",
		close: "Close",
	},
	de: {
		kindTitle: "Notiz",
		tickRead: "Lesen",
		tickEdit: "Ändern",
		find: "Notiz suchen",
		none: "Keine Notiz gefunden",
		noVault: "Kein Obsidian-Vault auf diesem Gerät",
		pickOne: "Notiz wählen",
		edit: "In Obsidian bearbeiten",
		choose: "Andere Notiz wählen",
		gone: (name: string) => `„${name}“ nicht gefunden. Vielleicht wurde sie umbenannt oder verschoben.`,
		tooLarge: "Diese Notiz ist zu groß zum Anzeigen.",
		needsUse: "Du brauchst Zugriff auf dieses Gerät, um eine Notiz zu wählen.",
		close: "Schließen",
	},
});
