// What Alfred asks before he does it: what deletes, and what reaches other people. By the call alone, so a rule can be
// tested. It is a net under what he is told (`persona.ts`), not a wall: a program can delete in ways no words show.

/** Pi's own tools that delete for good or let people in. His own reminders, and what an archive brings back, are free. */
const TOOLS = new Set([
	"pi__things__workspace__remove",
	"pi__things__workspace__remove_group",
	"pi__things__workspace__remove_member",
	"pi__things__workspace__invite",
	"pi__things__workspace__add_member",
]);

/** Where a command begins: a line, after `;`, `&&`, `|`, in `$(…)`, or behind `sudo` and `xargs`. */
const START = String.raw`(?:^|[;&|(\n\x60]|\b(?:sudo|xargs(?:\s+-\S+)*|exec|then|do|else)\s)\s*(?:\S*/)?`;
const begins = (words: string) => new RegExp(START + words, "i");
const COMMANDS = [
	begins(String.raw`(?:rm|rmdir|unlink|shred|trash)(?:\s|$)`),
	begins(String.raw`find\s[^\n]*\s-(?:delete|exec(?:dir)?\s+rm)\b`),
	begins(
		String.raw`git\s[^\n;|&]*\b(?:clean\s+-|reset\s+--hard|branch\s+-D|push\s[^\n;|&]*(?:--force|--delete|\s-f\b))`,
	),
	begins(String.raw`git\s[^\n;|&]*\bstash\s+(?:drop|clear)\b`),
	/\b(?:drop\s+(?:table|database)|delete\s+from|truncate\s+table)\b/i,
	// To people.
	begins(String.raw`(?:mail|mailx|sendmail|mutt|imsg)\s`),
	/\bosascript\b[\s\S]*\b(?:Messages|Mail)\b/i,
	begins(String.raw`gh\s+(?:pr|issue)\s+(?:create|comment|review|close|merge|delete)\b`),
	begins(String.raw`gh\s+(?:repo|release|gist)\s+(?:delete|create)\b`),
	/\bhooks\.slack\.com\b|\bapi\.telegram\.org\b|\bslack\.com\/api\/chat\./i,
];

/** What to ask the person before the call `name` with `args`; `undefined`: he may. */
export function asksFirst(name: string, args: Readonly<Record<string, unknown>>): string | undefined {
	if (name === "bash") {
		const command = typeof args.command === "string" ? args.command : "";
		return COMMANDS.some((pattern) => pattern.test(command)) ? command : undefined;
	}
	if (!TOOLS.has(name)) return undefined;
	const does = name.slice(name.lastIndexOf("__") + 2).replaceAll("_", " ");
	return `${does[0]?.toUpperCase()}${does.slice(1)}: ${JSON.stringify(args)}`;
}
