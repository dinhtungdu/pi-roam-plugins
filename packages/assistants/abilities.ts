// What an assistant can do, in the few kinds a person has a say in, and which of them a call is. By the call alone, so that a rule can be
// tested. For what no words show, such as a button pressed in a browser or a program that deletes, he has only what he is told (`persona.ts`):
// this is a net, not a wall.
import { obj, oneOf, type Static } from "@earendil-works/pi-roam/v1";

/** `ask`: each time, by a card with exactly what. */
export const Say = oneOf("free", "ask", "never");
export type Say = Static<typeof Say>;

/** `read`: search and read what was said in other sessions; `work`: start sessions and give them work; `write`: write in others or stop them; `people`: reach another person, or let one in. */
export const ABILITIES = ["read", "work", "write", "settings", "delete", "people"] as const;
export type Ability = (typeof ABILITIES)[number];
export const Ability = oneOf(...ABILITIES);
export const May = obj({ read: Say, work: Say, write: Say, settings: Say, delete: Say, people: Say });
export type May = Static<typeof May>;

export const AT_FIRST: May = {
	read: "free",
	work: "free",
	write: "free",
	settings: "free",
	delete: "ask",
	people: "ask",
};

/** Pi's and our own tools by their whole names. His own reminders, his memory, and what an archive brings back, are nobody's say. */
const TOOLS: Readonly<Record<string, Ability>> = {
	tung__assistants__sessions__search: "read",
	tung__assistants__sessions__read: "read",
	pi__sessions__session__make: "work",
	pi__coding__project__make: "work",
	tung__coordinator__workspace__make: "work",
	tung__assistants__sessions__hand_over: "work",
	pi__agent_to_agent__messages__send: "write",
	pi__agent_to_agent__messages__stop: "write",
	pi__things__workspace__remove: "delete",
	pi__things__workspace__remove_group: "delete",
	pi__things__workspace__remove_member: "delete",
	pi__control__plugins__remove: "delete",
	pi__things__workspace__invite: "people",
	pi__things__workspace__add_member: "people",
	pi__things__workspace__set_role: "people",
	pi__things__workspace__set_role_extra: "people",
};
/** What a tool's last word says where it isn't named above. */
const SETTINGS =
	/__(?:configure|set|switch|rename|move|hide|show_things|archive|set_private|unset_role|install|update|apply|restart)$/;
/** Not of the house: his own schedules, and what he looks after. */
const HIS_OWN = /^(?:badlogic__automation|tung__assistants)__/;

/** Where a command begins: a line, after `;`, `&&`, `|`, in `$(…)`, or behind `sudo` and `xargs`. */
const START = String.raw`(?:^|[;&|(\n\x60]|\b(?:sudo|xargs(?:\s+-\S+)*|exec|then|do|else)\s)\s*(?:\S*/)?`;
const begins = (words: string) => new RegExp(START + words, "i");
const DELETES = [
	begins(String.raw`(?:rm|rmdir|unlink|shred|trash)(?:\s|$)`),
	begins(String.raw`find\s[^\n]*\s-(?:delete|exec(?:dir)?\s+rm)\b`),
	begins(
		String.raw`git\s[^\n;|&]*\b(?:clean\s+-|reset\s+--hard|branch\s+-D|push\s[^\n;|&]*(?:--force|--delete|\s-f\b))`,
	),
	begins(String.raw`git\s[^\n;|&]*\bstash\s+(?:drop|clear)\b`),
	/\b(?:drop\s+(?:table|database)|delete\s+from|truncate\s+table)\b/i,
];
const REACHES = [
	begins(String.raw`(?:mail|mailx|sendmail|mutt|imsg)\s`),
	/\bosascript\b[\s\S]*\b(?:Messages|Mail)\b/i,
	begins(String.raw`gh\s+(?:pr|issue)\s+(?:create|comment|review|close|merge|delete)\b`),
	begins(String.raw`gh\s+(?:repo|release|gist)\s+(?:delete|create)\b`),
	/\bhooks\.slack\.com\b|\bapi\.telegram\.org\b|\bslack\.com\/api\/chat\./i,
];

export type Need = { readonly ability: Ability; readonly what: string };

/** What the call `name` with `args` needs; `undefined`: nothing a person has a say in. `memory`: the page he keeps. */
export function needOf(name: string, args: Readonly<Record<string, unknown>>, memory = ""): Need | undefined {
	if (name === "bash") {
		const command = typeof args.command === "string" ? args.command : "";
		if (DELETES.some((pattern) => pattern.test(command))) return { ability: "delete", what: command };
		if (REACHES.some((pattern) => pattern.test(command))) return { ability: "people", what: command };
		return undefined;
	}
	const ability =
		TOOLS[name] ??
		(name === "pi__prompt__instructions__write"
			? args.instructions === memory
				? undefined
				: "settings"
			: SETTINGS.test(name) && !HIS_OWN.test(name)
				? "settings"
				: undefined);
	if (ability === undefined) return undefined;
	const does = name.slice(name.lastIndexOf("__") + 2).replaceAll("_", " ");
	return { ability, what: `${does[0]?.toUpperCase()}${does.slice(1)}: ${JSON.stringify(args)}` };
}
