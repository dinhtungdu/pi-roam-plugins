// The agent's tools: drawing the map of the change where it works, and answering a person's note on it. The change itself is
// read here with git, where the agent works, so the map always comes with the code it describes.
import {
	agentKind,
	agentTool,
	type Context,
	contribute,
	defineFacet,
	described,
	obj,
	str,
} from "@earendil-works/pi-roam/v1";
import { chord, defineExtension, type ExecutionEnv, section, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { defineTool, HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentMap, type ChangeMap, ChangeMap as ChangeMapShape, type FilePatch } from "./contract.ts";
import { diffmapPlugin } from "./plugin.ts";

const DRAW = agentTool(AgentMap.name, "draw");
const ANSWER = agentTool(AgentMap.name, "answer");

/** The most a file's patch keeps, and all of them together: a map is for reading, not for generated files. */
const PATCH_MAX = 200_000;
const ALL_MAX = 1_500_000;
/** The most new, untracked files read. */
const UNTRACKED_MAX = 150;

type Out = { code: number; out: string };

async function git(env: ExecutionEnv, cwd: string, args: readonly string[], context: Context): Promise<Out> {
	let out = "";
	const done = await env.exec(
		["git", "-c", "core.quotePath=false", ...args],
		{
			cwd,
			timeout: 30_000,
			onOutput: (text, _c, { stream }) => {
				if (stream === "stdout") out += text;
			},
		},
		context,
	);
	return { code: done.ok ? done.value.exitCode : -1, out };
}

/** The branch the work left from, as far as can be told; the last commit when it is that branch itself. */
async function baseOf(env: ExecutionEnv, root: string, context: Context): Promise<{ name: string; commit: string }> {
	const head = (await git(env, root, ["rev-parse", "HEAD"], context)).out.trim();
	for (const name of ["origin/HEAD", "origin/main", "origin/master", "main", "master"]) {
		const found = await git(env, root, ["merge-base", "HEAD", name], context);
		const commit = found.out.trim();
		if (found.code === 0 && commit !== "") {
			return commit === head
				? { name: "the last commit", commit: head }
				: { name: name.replace(/\/HEAD$/, ""), commit };
		}
	}
	return { name: "the last commit", commit: head };
}

/** Splits git's unified diff into files: each its path, its counts and its hunks. */
export function filesOf(diff: string): FilePatch[] {
	const files: FilePatch[] = [];
	for (const part of diff.split(/^diff --git /m).slice(1)) {
		const lines = part.split("\n");
		const plus = lines.find((line) => line.startsWith("+++ "));
		const named =
			plus !== undefined && plus !== "+++ /dev/null" ? plus.slice(6) : /^a\/(.*) b\//.exec(lines[0] ?? "")?.[1];
		const path = (named ?? lines[0] ?? "").replace(/\t$/, "");
		const first = lines.findIndex((line) => line.startsWith("@@"));
		const hunks = first < 0 ? [] : lines.slice(first);
		while (hunks.at(-1) === "") hunks.pop();
		let added = 0;
		let removed = 0;
		for (const line of hunks) {
			if (line.startsWith("+")) added += 1;
			else if (line.startsWith("-")) removed += 1;
		}
		const patch = hunks.join("\n");
		files.push({ path, added, removed, patch: patch.length > PATCH_MAX ? "" : patch });
	}
	return files;
}

/** What changed where the agent works, since the branch it left from, new files included. */
async function changeIn(env: ExecutionEnv, context: Context): Promise<{ base: string; files: FilePatch[] }> {
	const top = await git(env, env.cwd, ["rev-parse", "--show-toplevel"], context);
	if (top.code !== 0) throw new Error(`${env.cwd} is in no git repository, so there is no change to draw.`);
	const root = top.out.trim();
	const base = await baseOf(env, root, context);
	const diff = await git(env, root, ["diff", "--no-color", "--no-ext-diff", "-U3", base.commit], context);
	const files = filesOf(diff.out);
	const untracked = (await git(env, root, ["ls-files", "--others", "--exclude-standard", "-z"], context)).out
		.split("\0")
		.filter((path) => path !== "")
		.slice(0, UNTRACKED_MAX);
	for (const path of untracked) {
		const one = await git(env, root, ["diff", "--no-index", "--no-color", "--", "/dev/null", path], context);
		files.push(...filesOf(one.out).map((file) => ({ ...file, path })));
	}
	let total = 0;
	for (const file of files) {
		total += file.patch.length;
		if (total > ALL_MAX) file.patch = "";
	}
	return { base: base.name, files };
}

/** What is wrong with a map, so the agent can mend it; and the files no box claims. */
function problemsOf(map: ChangeMap, files: readonly FilePatch[]): { problems: string[]; loose: string[] } {
	const layers = new Set(map.layers.map((layer) => layer.id));
	const boxes = new Set(map.boxes.map((box) => box.id));
	const problems: string[] = [];
	for (const box of map.boxes)
		if (!layers.has(box.layer)) problems.push(`Box ${box.id} names no layer: ${box.layer}.`);
	for (const edge of map.edges) {
		if (!boxes.has(edge.from) || !boxes.has(edge.to)) problems.push(`Edge ${edge.from} → ${edge.to} names no box.`);
	}
	for (const flow of map.flows) {
		for (const step of flow.steps)
			if (!boxes.has(step.box)) problems.push(`Flow "${flow.name}" names no box: ${step.box}.`);
	}
	const claimed = new Set(map.boxes.flatMap((box) => box.files));
	const loose = files.map((file) => file.path).filter((path) => !claimed.has(path));
	return { problems, loose };
}

const said = (text: string) => ({ output: [{ type: "text" as const, text }], structuredOutput: text });

const GUIDE = `A person can see this session's change as a map beside the chat (the Diff map plugin). When they ask for a map, or to \
review or walk through a large change, read the change first, then call \`${DRAW}\` in a script with its architecture: a few layers \
from entry points down to foundations, a box for each part a reader thinks of as one thing with the files that make it (every changed \
file in one box), edges for what calls or feeds what, and the flows worth walking step by step. Plain words a newcomer understands; \
draw it again after the change moved on. A person's question about the map arrives as a \`<map-note id="…">\` element: answer it with \
\`${ANSWER}\` ({ note: id, text }), in a few sentences of Markdown, it shows under their note on the map; then say in the chat in one \
line that you answered, unless they asked for more there.`;

export default defineFacet((host) => {
	contribute(host, diffmapPlugin.id("agent"), (part) => {
		const runtime = part.registry(WorkerRuntime);
		const session = () => runtime.value.session;
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: diffmapPlugin.id("tools"),
				namespace: {
					name: agentKind(AgentMap.name),
					description:
						"Diff map: draw this session's change as a map of its architecture beside the chat, and answer people's notes on it.",
				},
				tools: [
					defineTool({
						name: DRAW,
						description:
							"Draws the change in your working folder (everything since the branch it left from, new files included) as a map beside the chat, with the diff of each box's files. Answers what to mend: names that point nowhere, files no box claims (they show in a box of their own).",
						scope: "main",
						parameters: obj({ map: described(ChangeMapShape, "The change's architecture") }),
						structuredOutputSchema: str(),
						execute: async ({ map }, api, context) => {
							if (api.env === undefined)
								return said("This session works in no folder, so there is no change to draw.");
							const { base, files } = await changeIn(api.env, context);
							if (files.length === 0) return said(`Nothing changed since ${base}: no map drawn.`);
							const { problems, loose } = problemsOf(map, files);
							const drawn = loose.length === 0 ? map : withLoose(map, loose);
							await chord(
								async (ctx) =>
									(await ctx.get(AgentMap, { session: session() })).draw(
										{ map: drawn, files, base, at: Date.now() },
										ctx,
									),
								context,
							);
							const lines = [
								`Drawn: ${map.boxes.length} boxes over ${files.length} changed files since ${base}. The person opens it from the session's side menu, under Diff map.`,
								...problems,
							];
							if (loose.length > 0)
								lines.push(
									`No box claims ${loose.length} files, shown under Other: ${loose.slice(0, 30).join(", ")}${loose.length > 30 ? " …" : ""}.`,
								);
							return said(lines.join("\n"));
						},
					}),
					defineTool({
						name: ANSWER,
						description:
							"Answers a person's note on the map: the text shows under their note. Markdown, a few sentences.",
						scope: "main",
						parameters: obj({
							note: described(str({ min: 1 }), "The note's id"),
							text: str({ min: 1, max: 8000 }),
						}),
						structuredOutputSchema: str(),
						execute: async ({ note, text }, _api, context) => {
							const { found } = await chord(
								async (ctx) => (await ctx.get(AgentMap, { session: session() })).answer({ note, text }, ctx),
								context,
							);
							return said(
								found
									? "Answered on the map."
									: `There is no note ${note} on the map: it may have been removed.`,
							);
						},
					}),
				],
				sections: [section("diffmap", async () => GUIDE)],
			}),
		]);
	});
});

/** The map with a box for the files no box claims, in its last layer. */
function withLoose(map: ChangeMap, loose: readonly string[]): ChangeMap {
	const layer = map.layers.at(-1)?.id ?? "other";
	return {
		...map,
		boxes: [
			...map.boxes,
			{ id: "other", layer, name: "Other", note: "Files no part of the map claims.", files: [...loose] },
		],
	};
}
