// What is decided without a disk or a session: which commands a project suggests, how the files stand against a run, when
// two failures are the same, and when a goal is over.
import type { Goal, Result, Standing } from "./contract.ts";

/** How much of a command's output is kept: its end, where a failure is said. */
export const OUTPUT_KEPT = 6_000;

/** How often one failure may come back before a goal gives up on it. */
export const COMES_BACK = 2;

const SCRIPTS = ["check", "typecheck", "type-check", "lint", "test"];
const LOCKS = [
	["pnpm-lock.yaml", "pnpm"],
	["yarn.lock", "yarn"],
	["bun.lock", "bun"],
	["bun.lockb", "bun"],
] as const;
/** The files `suggested` reads or looks for. */
export const LOCK_FILES: readonly string[] = LOCKS.map(([file]) => file);

/** The commands the project's own files name, `package.json` and `Makefile` given as their text. */
export function suggested(files: {
	readonly packageJson?: string | undefined;
	readonly makefile?: string | undefined;
	readonly locks: readonly string[];
}): string[] {
	const runner = LOCKS.find(([file]) => files.locks.includes(file))?.[1] ?? "npm";
	const scripts = scriptsIn(files.packageJson);
	const named = SCRIPTS.filter((name) => {
		const script = scripts[name];
		// What `npm init` writes is no test.
		return typeof script === "string" && !script.includes("no test specified");
	}).map((name) => (name === "test" && runner !== "bun" ? `${runner} test` : `${runner} run ${name}`));
	const targets = SCRIPTS.filter((name) => new RegExp(`^${name}\\s*:(?!=)`, "m").test(files.makefile ?? ""));
	return [...named, ...targets.map((name) => `make ${name}`)];
}

function scriptsIn(packageJson: string | undefined): Readonly<Record<string, unknown>> {
	try {
		const { scripts } = JSON.parse(packageJson ?? "{}") as { scripts?: Record<string, unknown> };
		return scripts ?? {};
	} catch {
		return {};
	}
}

/** One command a line, as a person writes them. */
export const commandsIn = (text: string): string[] => [
	...new Set(
		text
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line !== ""),
	),
];

export const sameCommands = (a: readonly string[], b: readonly string[]) =>
	a.length === b.length && a.every((command, at) => command === b[at]);

/** What a finished run kept: the files it was of (`""`: they changed meanwhile) and how each command went. */
export type Run = { readonly tree: string; readonly results: readonly Result[]; readonly at: number };

/** How the files with fingerprint `tree` (`""`: not known) stand, given the last run. */
export function standingOf(commands: readonly string[], run: Run | null, tree: string): Exclude<Standing, "running"> {
	if (commands.length === 0) return "none";
	if (run === null) return "unknown";
	const ran = run.results.map(({ command }) => command);
	if (run.tree === "" || run.tree !== tree || !sameCommands(ran, commands)) return "stale";
	return passes(run.results) ? "passed" : "failed";
}

export const passes = (results: readonly Result[]) => results.every(({ state }) => state === "passed");

// biome-ignore lint/suspicious/noControlCharactersInRegex: a terminal's own.
const ESCAPES = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g;

/** The end of `output` as a person reads it: no colours, a line rewritten in place as it was left. */
export function endOf(output: string, kept = OUTPUT_KEPT): string {
	const text = output
		.replace(ESCAPES, "")
		.replaceAll("\r\n", "\n")
		.replace(/^.*\r(?=[^\n])/gm, "")
		.replaceAll("\r", "")
		.trimEnd();
	if (text.length <= kept) return text;
	const end = text.slice(-kept);
	const line = end.indexOf("\n");
	return `…\n${line < 0 || line > 500 ? end : end.slice(line + 1)}`;
}

/** A line that says what failed, and lines that name such words without it: what passed, a count of none, a command. */
const FAILS =
	/^\s*(?:✖|✗|✘|×|❌|not ok\b|FAIL|E\s{2,})|\b(?:error|fail(?:ed|ures?)|panic|exception|traceback|expected)\b|Error\b/i;
const FINE = /^\s*(?:✔|✓|√|ok\b|PASS|>|ℹ)|\b0 (?:errors?|fail(?:ed|ures?)?)\b/i;
/** How much of an output shows before all of it is asked for. */
const GIST = { lines: 12, length: 1_000 };

/** A step of the way to an error: two say where it was, the rest is for whoever asks for all of it. */
const STEP = /^\s*(?:at\s\S|File ")/;
const STEPS = 2;

/** The part of an output that says how it went: from the first line that says what failed, or its end. */
export function gistOf(output: string): string {
	let steps = 0;
	const lines = output.split("\n").flatMap((line) => {
		steps = STEP.test(line) ? steps + 1 : 0;
		if (steps <= STEPS) return [line];
		return steps === STEPS + 1 ? [line.replace(/\S.*/, "…")] : [];
	});
	const found = lines.findIndex((line) => FAILS.test(line) && !FINE.test(line));
	// A few lines more than shown are no reason to hide them.
	if (lines.length <= GIST.lines + 3 && output.length <= GIST.length) return lines.join("\n");
	const last = Math.max(0, lines.length - GIST.lines);
	// With the line above it, which often is the file it is about.
	const above = found > 0 && !FINE.test(lines[found - 1] ?? "") && lines[found - 1]?.trim() !== "" ? 1 : 0;
	const from = found < 0 ? last : Math.min(found - above, last);
	const text = lines.slice(from, from + GIST.lines).join("\n");
	if (text.length <= GIST.length) return text.trimEnd();
	return found < 0 ? `…${text.slice(-GIST.length)}` : `${text.slice(0, GIST.length)}…`;
}

/** A request that went well or was meant for elsewhere, or a line of an app's log: what goes on under any page. */
const TRAFFIC = /^(?:(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) .* → (?:[123]\d\d\b|kept from it).*|log: .*)$/;
const GLANCE = 5;
/** Whether what was read under a step that went well tells a person something at a glance, beside the step's picture. */
export const tells = (text: string): boolean => {
	const lines = text.split("\n").filter((line) => line.trim() !== "");
	return lines.length <= GLANCE && !lines.every((line) => TRAFFIC.test(line));
};

/**
 * What names a failure, the same whenever it comes back: the commands that failed and what they said, without what
 * differs from one run to the next (times, temporary folders, the order tests end in).
 */
export function failureOf(results: readonly Result[]): string {
	return results
		.filter(({ state }) => state === "failed")
		.map(({ command, exit, output }) => {
			const lines = output
				.split("\n")
				.map((line) =>
					line
						.replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?/g, "")
						.replace(/\b\d{1,2}:\d\d:\d\d\b/g, "")
						.replace(/\b\d+(?:\.\d+)?\s?(?:ms|s|sec|seconds|m|min)\b/g, "")
						.replace(/(duration_ms|took|time:?|in)\s+[\d.]+/gi, "$1")
						.replace(/\/(?:private\/)?(?:tmp|var\/folders)\/\S+/g, "")
						.replace(/\s+/g, " ")
						.trim(),
				)
				.filter((line) => line !== "");
			return hashOf([command, exit, ...lines.sort()].join("\n"));
		})
		.join(" ");
}

/** Short and stable: it only tells one text from another. */
function hashOf(text: string): string {
	let [a, b] = [0x811c9dc5, 0x01000193];
	for (let at = 0; at < text.length; at++) {
		const code = text.charCodeAt(at);
		a = Math.imul(a ^ code, 0x01000193);
		b = Math.imul(b + code, 0x85ebca6b) ^ (b >>> 13);
	}
	return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** The goal after a round whose checks failed as `failure` says: over, or a round further. */
export function afterFailure(goal: Goal, failure: string): Goal {
	const cameBack = goal.failures.filter((one) => one === failure).length;
	const next = { ...goal, failures: [...goal.failures, failure] };
	if (cameBack >= COMES_BACK) return { ...next, over: "same" };
	if (goal.round >= goal.rounds) return { ...next, over: "rounds" };
	return { ...next, round: goal.round + 1 };
}
