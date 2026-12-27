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
		gone: (name: string) => `“${name}” isn’t in the vault any more. It may have been renamed or moved.`,
		tooLarge: "This note is too large to show here.",
		needsUse: "Only people who may use this machine can choose a note.",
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
		gone: (name: string) => `„${name}“ ist nicht mehr im Vault. Vielleicht wurde sie umbenannt oder verschoben.`,
		tooLarge: "Diese Notiz ist zu groß, um sie hier zu zeigen.",
		needsUse: "Nur wer dieses Gerät verwenden darf, kann eine Notiz wählen.",
	},
});
