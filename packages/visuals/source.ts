// What a drawn block says and what comes back from it. Pure, so tests read it without a page.

/** How every drawing starts: the library's root component. */
const START = "root = Card(";

/** What a code block of an answer is: a drawing, perhaps one once more of it is written, or code. */
export function kindOf(code: string, writing: boolean): "drawing" | "maybe" | "code" {
	const text = code.trimStart();
	if (text.startsWith(START)) return "drawing";
	return writing && START.startsWith(text) ? "maybe" : "code";
}

/** The person's message for a press: the button's words, then each field of its form that has a value. */
export function saidBy(message: string, form: unknown): string {
	const lines: string[] = [];
	if (typeof form === "object" && form !== null)
		for (const [name, field] of Object.entries(form)) {
			const said = wordsOf(kept(field));
			if (said !== "") lines.push(`- ${name}: ${said}`);
		}
	return lines.length === 0 ? message : `${message}\n\n${lines.join("\n")}`;
}

/** Every text in the code of a drawing. */
function textsIn(code: string): Set<string> {
	const texts = new Set<string>();
	for (const [quoted] of code.matchAll(/"(?:[^"\\\n]|\\.)*"/g)) {
		try {
			texts.add(JSON.parse(quoted));
		} catch {
			// Not whole, or no JSON string: nothing that is drawn.
		}
	}
	return texts;
}

/** The choice drawn from `code` that message `text` makes ("Use SQLite"), in the words of its button. */
export function choiceIn(code: string, text: string): string | undefined {
	if (!code.includes("Choices(")) return undefined;
	const said = text.trim();
	const verbs = [...textsIn(code), "Use"];
	for (const [call] of code.matchAll(/\bChoice\(\s*"(?:[^"\\\n]|\\.)*"/g))
		for (const name of textsIn(call)) {
			// Someone else's message has their name before its words.
			const words = verbs.map((verb) => `${verb} ${name}`).filter((one) => said.endsWith(one));
			if (words.length > 0) return words.sort((a, b) => b.length - a.length)[0];
		}
	return undefined;
}

/** What a sent form said: the button's words, and each field with its value. */
export type Reply = { readonly said: string; readonly fields: readonly (readonly [name: string, value: string])[] };

/**
 * The reply message `text` is to the form drawn from `code`; `undefined` where it isn't one. Read from the conversation,
 * so a form is known to be sent after a reload and on every device: its first line is a button's words and the lines
 * after it name its fields, as `saidBy` wrote them.
 */
export function replyIn(code: string, text: string): Reply | undefined {
	if (!code.includes("Form(")) return undefined;
	const [first = "", ...rest] = text.trim().split("\n");
	const words = textsIn(code);
	// Someone else's message has their name before its words.
	const said = [...words].filter((one) => one !== "" && first.endsWith(one)).sort((a, b) => b.length - a.length)[0];
	if (said === undefined) return undefined;
	const names = [...words].sort((a, b) => b.length - a.length);
	const fields: [string, string][] = [];
	for (const line of rest) {
		const name = names.find((one) => one !== "" && line.startsWith(`- ${one}: `));
		const last = fields.at(-1);
		if (name !== undefined) fields.push([name, line.slice(name.length + 4)]);
		// A longer text goes on in lines of its own.
		else if (last !== undefined) last[1] += `\n${line}`;
	}
	// With nothing filled in, only a button's own words tell; other parts' presses are no answer to the form.
	const isButton = [`Button(${JSON.stringify(said)}`, `@ToAssistant(${JSON.stringify(said)}`].some((call) =>
		code.includes(call),
	);
	return fields.length > 0 || isButton ? { said, fields } : undefined;
}

/** A field's value, which OpenUI keeps beside its component's name. */
function kept(field: unknown): unknown {
	return typeof field === "object" && field !== null && "value" in field ? field.value : field;
}

function wordsOf(value: unknown): string {
	if (value === null || value === undefined || value === "" || value === false) return "";
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	if (Array.isArray(value)) return value.map(wordsOf).filter(Boolean).join(", ");
	if (typeof value !== "object") return String(value).trim();
	const entries = Object.entries(value);
	// Ticks: the names of those that are on.
	if (entries.every(([, on]) => typeof on === "boolean"))
		return entries
			.filter(([, on]) => on)
			.map(([name]) => name)
			.join(", ");
	return entries
		.map(([name, one]) => [name, wordsOf(one)])
		.filter(([, one]) => one !== "")
		.map(([name, one]) => `${name} ${one}`)
		.join(", ");
}

/** What of Pi an address names, `pi:<place>` or `pi:<place>/<thing>`: a session, or a note, a document, a board. */
export function inPi(url: unknown): { readonly workspace: string; readonly thing: string | undefined } | undefined {
	const [, workspace, thing] = (typeof url === "string" && /^pi:([\w-]+)(?:\/([\w-]+))?$/.exec(url)) || [];
	return workspace === undefined ? undefined : { workspace, thing };
}

/** The web address a drawing may open. */
export function webAddress(url: unknown): string | undefined {
	if (typeof url !== "string" || !URL.canParse(url)) return undefined;
	return /^https?:$/.test(new URL(url).protocol) ? url : undefined;
}
