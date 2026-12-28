// The texts people read. What agents read is in `tools.ts` and `trouble.ts`.
import { webPlugin } from "./plugin.ts";

export const messages = webPlugin.messages({
	en: {
		kindTitle: "Web",
		tickRead: "See the web settings",
		tickUse: "Search the web and read pages",
		tickEdit: "Turn web tools on or off",
		tickChoose: "Choose the search service and key",
		hiddenLine: "Disabled here: agents can't use the web here or below.",
		note: "Agents can't sign in to sites, or reach this machine and its network.",
		toolSearch: "Search the web",
		toolOpen: "Open pages",
		toolCheck: "Check claims against sources",
		searchWith: "Search with",
		google: "Google, by Antigravity",
		googleGoes: "Searches go to Google, or to Exa if Google doesn't answer or others can write in the session.",
		free: (name: string) => `${name}, no key`,
		keyed: (name: string) => `${name}, your key`,
		goesTo: (name: string) => `Searches go to ${name}.`,
		keyFor: (name: string) => `Key for ${name}`,
		keyHint: "Paste it here",
		keyFrom: "Get a key",
		keyKept: "Kept in Pi's vault",
		saveKey: "Save and use",
		removeKey: "Remove the key",
		noKey: "Add a key first.",
		// The steps in a chat.
		searched: (query: string) => `Searched for ${query}`,
		searching: (query: string) => `Searching for ${query}`,
		searchedPlain: "Searched the web",
		searchingPlain: "Searching the web",
		opened: (host: string) => `Read ${host}`,
		opening: (host: string) => `Reading ${host}`,
		openedPlain: "Read a page",
		openingPlain: "Reading a page",
		readOn: "Read more of a page",
		readingOn: "Reading more of a page",
		checked: (claim: string) => `Checked ${claim}`,
		checking: (claim: string) => `Checking ${claim}`,
		checkedPlain: "Checked a claim",
		checkingPlain: "Checking a claim",
		searchedTimes: (count: number, place: "first" | "later") =>
			`${place === "first" ? "Searched" : "searched"} the web${count === 1 ? "" : ` ${count} times`}`,
		openedTimes: (count: number, place: "first" | "later") =>
			`${place === "first" ? "Read" : "read"} ${count === 1 ? "a web page" : `${count} web pages`}`,
		checkedTimes: (count: number, place: "first" | "later") =>
			`${place === "first" ? "Checked" : "checked"} ${count === 1 ? "a claim" : `${count} claims`}`,
		nothingFound: "Nothing found",
	},
});
