// A Pi with a small project and a session in it whose agent, whoever looks at its change and whoever proves it answer by a
// script, each by its own part of it. No page is open. For the tests.
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	arr,
	BACKGROUND_CONTEXT as context,
	editor,
	idOf,
	obj,
	opt,
	plugin,
	type SessionId,
	str,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { FILES, project, projectAt } from "../../drive/test/projects.ts";
import { Proof } from "../contract.server.ts";
import { type Now, type Point, SessionChecks, type Tried, TriedEntry } from "../contract.ts";
import { RoundStore } from "../rounds.ts";
import { SettingsKind } from "../settings.ts";
import { agentOf } from "../where.ts";
import { at, sessionIn } from "./shop.ts";

/**
 * Pi's test model provider answers a conversation by how many answers it has. The look at a change has none before it, and
 * each proof is a conversation of its own, so here a script's answers say whose they are: the nth look and the nth proof
 * take the nth of theirs.
 */
export const Voices = plugin("acme.voices").thing("faux", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	ticks: {},
	input: obj({ script: opt(arr(str())) }),
});
export async function voices(): Promise<string> {
	const folder = await mkdtemp(join(tmpdir(), "voices-"));
	await cp(TEST_MODEL_PROVIDER, folder, { recursive: true });
	const code = await readFile(join(folder, "worker.ts"), "utf8");
	const patched = code
		.replace(
			"const script = JSON.parse(options?.env?.[SCRIPT_ENV] ?? '[\"ok\"]') as string[];",
			`const all = (JSON.parse(options?.env?.[SCRIPT_ENV] ?? '["ok"]') as string[]).map((one) => one.split("\\u0002"));
			const first = JSON.stringify(context.messages.find(({ role }) => role === "user") ?? "");
			const voice = JSON.stringify(context).includes("You look at a change an agent made") ? "look" : first.includes("Prove whether a piece of work") ? "proof" : "";
			const seen: Record<string, string[]> = existsSync(SEEN) ? JSON.parse(readFileSync(SEEN, "utf8")) : {};
			const key = voice + options?.env?.[SCRIPT_ENV];
			seen[key] ??= [];
			const known = seen[key];
			if (voice === "look") known.push("");
			else if (!known.includes(first.slice(0, 200) + first.slice(-200))) known.push(first.slice(0, 200) + first.slice(-200));
			const nth = voice === "look" ? known.length : known.indexOf(first.slice(0, 200) + first.slice(-200)) + 1;
			writeFileSync(SEEN, JSON.stringify(seen));
			const mine = all.filter(([of]) => voice === "" ? of === "" : of === voice + nth);
			const last = all.filter(([of]) => of?.startsWith(voice) === true && of !== "").at(-1)?.[0];
			const script = (mine.length > 0 || voice === "" ? mine : all.filter(([of]) => of === last)).map(([, text = "ok"]) => text);`,
		)
		.replace(
			"/** A faux provider",
			`const SEEN = ${JSON.stringify(join(folder, "seen.json"))};\n\n/** A faux provider`,
		)
		// A session's worker ends when it has nothing to do, and the next one goes on.
		.replace(/^import/m, 'import { existsSync, readFileSync, writeFileSync } from "node:fs";\nimport');
	if (patched === code) throw new Error("Pi's test model provider is another by now");
	await writeFile(join(folder, "worker.ts"), patched);
	// Pi keeps its own names to itself.
	for (const file of ["plugin.json", "contract.ts"]) {
		const text = await readFile(join(folder, file), "utf8");
		await writeFile(
			join(folder, file),
			text
				.replaceAll('"pi.test-model-provider"', '"acme.voices"')
				.replace('"title"', '"version": "0.1.0",\n\t"title"'),
		);
	}
	return folder;
}

export { FILES };
type Said = { readonly by: "" | "look" | "proof"; readonly says: readonly string[] };
/** The script of all three, from what each does in turn. */
export const scriptOf = (parts: readonly Said[]): Script => {
	const nth = { look: 0, proof: 0 };
	return parts.flatMap(({ by, says }) => {
		const of = by === "" ? "" : `${by}${++nth[by]}`;
		return says.map((one) => `${of}\u0002${one}`);
	});
};
export type Script = Parameters<typeof sessionIn>[3];

/** The agent does `code` and answers `words`. */
export const does = (code: string, words = "Done."): Said => ({
	by: "",
	says: [callAnswer("codemode", { code }), words],
});
/** It only answers. */
export const answers = (words: string): Said => ({ by: "", says: [words] });
/** It writes `files` and says that it is done, or what `words` say. */
export const writes = (files: Readonly<Record<string, string>>, words = "Done, and it works: I tested all of it.") =>
	does(
		Object.entries(files)
			.map(([path, content]) => `await tools.write(${JSON.stringify({ path, content })});`)
			.join("\n"),
		words,
	);
/** What the look at a change answers. */
export const judges = (points: readonly (string | { text: string; mends: boolean })[], how: object = {}): Said => ({
	by: "look",
	says: [JSON.stringify({ done: true, seen: true, points, ...how })],
});

/**
 * Whoever proves: starts the app by `plan`, does `steps` and puts down `proofs`, whose steps say which one they mean.
 * What each tool answered is thrown where it is refused.
 */
export const proves = (
	plan: object,
	steps: readonly object[],
	proofs: readonly object[],
	{ before, words = "DONE" }: { readonly before?: string; readonly words?: string } = {},
): Said => ({
	...does(
		`const read = await tools.tung__checks__points({});
if (!/for you to prove/.test(read.next)) throw new Error(read.next);
const runOf = async (at) => {
	const begun = await tools.tung__drive__app__start({ plan: ${JSON.stringify(plan)}, ...(at === "" ? {} : { at }) });
	if (begun.kind === "failed") return begun.run;
	if (begun.kind !== "ready") throw new Error(JSON.stringify(begun));
	${steps.length === 0 ? "" : `await tools.tung__drive__app__use({ steps: ${JSON.stringify(steps)} });`}
	await tools.tung__drive__app__stop({ brief: true });
	return begun.run;
};
const before = ${before === undefined ? "undefined" : `await runOf(${JSON.stringify(before)})`};
const run = await runOf("");
for (const proof of ${JSON.stringify(proofs)}) {
	if (proof.steps?.length) proof.steps.at(-1).against = true;
	await tools.tung__checks__prove({ ...(proof.unchecked === undefined ? { run } : {}), ...(before === undefined ? {} : { before }), ...proof });
}`,
		words,
	),
	by: "proof",
});

export const COMMAND = {
	surface: "command",
	folder: "",
	prepare: [],
	run: [],
	env: {},
	open: "",
	shows: "",
};

/** `files`: a project made of them; or the folder of one that is there already, which stays. */
export async function world(
	files: Readonly<Record<string, string>> | string,
	beside: readonly string[] = [],
	/** Starts Pi, if by itself it isn't enough: with a browser, say. */
	starts: (plugins: string[]) => Promise<TestServer> = (plugins) => testServer({ plugins }, context),
) {
	const folder = typeof files === "string" ? projectAt(files) : await project(files);
	const provider = await voices();
	let server = await starts([at("../"), at("../../drive/"), provider, ...beside]);
	const owner = await machineOwner(server, context);
	const onPage = <T>(session: SessionId, holds: (now: Now, points: readonly Point[]) => T | false, what: string) =>
		server.client(owner, context).then((client) =>
			client.root(async (ctx) => {
				const page = await ctx.get(SessionChecks, { session });
				// Either may be the last to change.
				let found: T | false = false;
				const look = () => {
					found = holds(page.now.value, page.points.value);
					return found !== false;
				};
				await Promise.any([until(page.now, look, within(what, ctx)), until(page.points, look, within(what, ctx))]);
				return found as T;
			}, context),
		);
	const self = {
		folder,
		owner,
		get server() {
			return server;
		},
		session: (parts: readonly Said[], name?: string, at = folder.root) =>
			sessionIn(server, owner, at, scriptOf(parts), name, Voices),
		/** A person writes to the session. */
		say: (session: SessionId, text: string) =>
			server.host.root(async (ctx) => {
				const author = { kind: "person", person: owner.person, name: "Ann" } as const;
				await (await ctx.get(SessionControl, { session })).send(
					{ text, author, requestId: crypto.randomUUID() },
					ctx,
				);
			}, context),
		answers: (session: SessionId) =>
			server.host.root(
				async (ctx) => (await (await ctx.get(SessionControl, { session })).answer({ entries: 100 }, ctx)).answers,
				context,
			),
		onPage,
		now: (session: SessionId) =>
			server.host.root(
				async (ctx) => (await ctx.get(SessionControl, { session })).answer({ entries: 100 }, ctx),
				context,
			),
		round: (session: SessionId) =>
			server.host.root(
				async (ctx) => (await (await ctx.get(RoundStore, {})).rounds.one.page({ session }, 1, ctx)).items[0],
				context,
			),
		/** How its points stand. */
		points: (session: SessionId) =>
			server.host.root(
				async (ctx) =>
					(await (await ctx.get(Proof, {})).points({ session }, ctx)).points.map(({ standing }) => standing),
				context,
			),
		/** The project's switch, as set above every session here. */
		switched: (session: SessionId, on: boolean) =>
			server.host.root(async (ctx) => {
				const pi = await (await ctx.get(Things, {})).pi({}, ctx);
				const { list } = await ctx.get(ThingsList, { workspace: session, kind: SettingsKind.name, from: "" });
				const { rows } = await until(list, (now) => now.rows.length > 0, within("the switch", ctx));
				const thing = idOf(SettingsKind, rows[0] as never) as never;
				await withTicks(await ctx.get(SettingsKind.contract, { workspace: pi, thing }), "edit")?.change(
					{ on },
					ctx,
				);
			}, context),
		/** The entries of its main conversation, as a person's page reads them. */
		entries: async (session: SessionId, conversation: ConversationKey = ROOT_MAIN) =>
			(await server.client(owner, context)).root(async (ctx) => {
				const held = withTicks(await ctx.get(AgentConversation, { session, conversation }), "read");
				return (await held?.entries({ order: "ascending", limit: 100 }, ctx)) as unknown as {
					readonly items: readonly { readonly kind: string; readonly data: unknown; readonly model?: unknown }[];
				};
			}, context),
		/** What this plugin said to one of its agents, the main one or by its conversation, as its model reads it. */
		told: async (session: SessionId, conversation: string = ROOT_MAIN) => {
			const { items } = await self.entries(session, conversation as ConversationKey);
			return items
				.filter((entry) => JSON.stringify(entry.data ?? "").includes("tung.checks"))
				.flatMap(({ model }) => (model as { content: { text?: string }[] }[]).flatMap(({ content }) => content))
				.map(({ text = "" }) => text)
				.join("\n\n");
		},
		/** The lines in its conversation about how it went. */
		lines: async (session: SessionId) =>
			(await self.entries(session)).items
				.filter(({ kind }) => kind === TriedEntry.kind)
				.map(({ data }) => {
					const { then, failed, proven, all } = ((data as { drawn?: Tried }).drawn ?? data) as Tried;
					return then === "done" ? `done ${proven} proven of ${all}` : `${then} ${failed} failed of ${all}`;
				}),
		until: async (holds: () => Promise<boolean>, what: string) => {
			for (let tries = 0; tries < 400; tries++) {
				if (await holds()) return;
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
			throw new Error(`waited for ${what}`);
		},
		/** What someone's press asks for: prove it now. */
		prove: (session: SessionId) =>
			server.host.root(async (ctx) => void (await (await ctx.get(Proof, {})).prove({ session }, ctx)), context),
		/** What each of its conversations cost, by the ledger Pi's figures are read from; a model by script has only words. */
		spent: async (session: SessionId, words = true) => {
			const agent = await server.host.root(async (ctx) => {
				const all = await (await agentOf(session, ctx)).archivedSubagents.watch(ctx);
				await all.stop();
				return all.value.rows.map(({ conversation }) => conversation);
			}, context);
			const costs: Record<string, number> = {};
			const client = await server.client(owner, context);
			for (const conversation of [ROOT_MAIN, ...agent])
				costs[conversation] = await client.root(async (ctx) => {
					const held = withTicks(await ctx.get(AgentConversation, { session, conversation }), "read");
					if (held === undefined) return 0;
					const view = (await until(held.view, (now) => now !== null, ctx)) as {
						readonly docs: Record<
							string,
							{ models: Record<string, { cost: { total: number }; output: number }> }
						>;
					};
					return Object.values(view.docs["pi.usage"]?.models ?? {}).reduce(
						(sum, { cost, output }) => sum + (cost.total || (words ? output : 0)),
						0,
					);
				}, context);
			return costs;
		},
		read: (path: string) => readFile(join(folder.root, path), "utf8"),
		restart: async () => {
			server = await server.restart(context);
		},
		close: async () => {
			await server.close(context);
			await folder.gone();
			await rm(provider, { recursive: true, force: true });
		},
	};
	return self;
}
export type World = Awaited<ReturnType<typeof world>>;
