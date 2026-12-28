// The titles on a session's worker: after an answer in the main conversation, a session still named by its first
// message gets a title from a cheap model, checked once more after the next answer. It renames as the session's agents,
// and only while the name is the one it read before asking.
import {
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	contribute,
	defineFacet,
	method,
	nullable,
	obj,
	reportError,
	str,
	Workspace,
	withAbortSignal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { conversationKey, inputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	defineExtension,
	type EntryId,
	GenerationTask,
	hook,
	type RunEndApi,
	recordUsage,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import {
	HarnessPlugins,
	type InterfaceHeld,
	SessionHarness,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { cheapModel } from "./cheap.ts";
import { serveDoings } from "./doings.ts";
import { titlesPlugin } from "./plugin.ts";
import { INSTRUCTIONS, isDue, quoted, RECENT_MAX, titleIn } from "./title.ts";
import { saidIn, type Turn, textOf, turnOf } from "./turns.ts";

/** How long the model may take. */
const TIMEOUT = 60_000;
/** Some 2,000 tokens in and 10 out. */
const IN_PER_OUT = 200;
/** How many entries one read takes, and how many are read at most: tool calls and results are entries too. */
const PAGE = 100;
const ENTRIES_MAX = 2_000;

const Kept = obj({ given: nullable(obj({ title: str(), checked: bool() })) });

const KeptTitle = titlesPlugin.document("kept", {
	schema: Kept,
	version: 1,
	persist: true,
	initial: () => ({ given: null }),
	// A small value written whole: only the latest is kept.
	checkpointWhen: () => true,
});

/** The title given last and its one write. This plugin's only: it checks no caller. */
const Store = titlesPlugin.local("store", {
	version: 1,
	params: {},
	members: { kept: Kept, put: method(Kept) },
});

export default defineFacet((host) => {
	let held: readonly InterfaceHeld<typeof ModelProvider>[] = [];
	serveDoings(host, () => held);
	host.serve(Store, (_params, self) => {
		const kept = self.document(KeptTitle);
		return {
			kept,
			put: ({ given }, ctx) =>
				self.tx(async (tx) => {
					(await tx.draft(kept)).given = given;
					return null;
				}, ctx),
		};
	});
	contribute(host, titlesPlugin.id("titling"), (self) => {
		const harness = self.registry(SessionHarness);
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const code = self.registry(ModelProviderCode);
		thingHarness(self, ModelProvider, (things) => {
			held = things;
			return {};
		});
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		const closing = new AbortController();
		self.open(
			async () => closing,
			(open) => open.abort(),
		);
		/** One answer after another: the second's title reads what the first's gave. */
		let turn: Promise<void> = Promise.resolve();

		/** The title a cheap model writes, `undefined` when no model can be asked. */
		const ask = async (content: string, api: RunEndApi, context: Context, signal: AbortSignal) => {
			const durable = harness.value?.durable;
			const conversation = await durable?.conversation(api.conversationId, context);
			const chosen = (await conversation?.agent(context))?.model;
			if (durable === undefined || !chosen) return undefined;
			const { session, host: worker } = runtime.value;
			const own = api.models.getModel(chosen.provider, chosen.modelId);
			const asked =
				(await cheapModel(
					{ session, host: worker, held, code: (kind) => code.value.get(kind)?.value },
					{ provider: chosen.provider, own: chosen.modelId, inPerOut: IN_PER_OUT, orOwn: false },
					context,
				)) ??
				(own && { models: api.models, model: own });
			if (asked === undefined) return undefined;
			const { models, model } = asked;
			const message = await models.completeSimple(
				model,
				{ systemPrompt: INSTRUCTIONS, messages: [{ role: "user", content, timestamp: Date.now() }] },
				// Asked once: nothing would read a cache entry.
				{ signal, cacheRetention: "none" },
			);
			// What it cost counts whatever came of it.
			await durable.commit(
				(tx) => recordUsage(tx, api.conversationId, "models", `${model.provider}/${model.id}`, message.usage),
				BACKGROUND_CONTEXT,
			);
			if (message.stopReason !== "stop")
				throw new Error(message.errorMessage ?? `the model ended with ${message.stopReason}`);
			const title = titleIn(textOf(message.content));
			if (title === undefined) throw new Error("the model answered no title");
			return title;
		};

		const title = async (answer: EntryId, api: RunEndApi) => {
			const signal = AbortSignal.any([closing.signal, AbortSignal.timeout(TIMEOUT)]);
			const context = withAbortSignal(signal, BACKGROUND_CONTEXT);
			const { session, host: worker } = runtime.value;
			const given = await worker.root(async (ctx) => (await ctx.get(Store, {})).kept.value.given, context);
			// Checked already: nothing left to do in this session, whatever its name is.
			if (given?.checked) return;
			const name = await worker.root(
				async (ctx) => (await ctx.get(Workspace, { workspace: session })).info.value.name,
				context,
			);
			const first = await firstSaid(api, context);
			if (!isDue(name, first, given)) return;
			const again = given !== null && name === given.title;
			const next = await ask(
				quoted(first, await recentTurns(api, answer, context), again ? name : undefined),
				api,
				context,
				signal,
			);
			if (next === undefined) return;
			await worker.root(async (ctx) => {
				const place = await ctx.get(Workspace, { workspace: session });
				// Renamed while the model wrote: that name stays.
				if (place.info.value.name !== name) return;
				const rename = withTicks(place, "rename");
				// The session's agents may not rename it: their role there is a person's choice.
				if (rename === undefined) return;
				if (next !== name) await rename.setName({ name: next }, ctx);
				await (await ctx.get(Store, {})).put({ given: { title: next, checked: again } }, ctx);
			}, context);
		};

		self.contribute(HarnessPlugins, [
			defineExtension({
				name: titlesPlugin.id("titling"),
				hooks: [
					hook(GenerationTask, {
						onRunEnd: (end, api) => {
							const now = settings.value;
							if (end.kind !== "answered" || end.reason !== "answer" || end.cut !== undefined) return;
							// A subagent's conversation names no session.
							if (!now?.known || now.ended || now.main !== conversationKey(api.conversationId)) return;
							busy.set(busy.value + 1);
							turn = turn
								.then(() => title(end.answer, api))
								.catch((error: unknown) => {
									if (!closing.signal.aborted)
										reportError("titles: titling the session", error, BACKGROUND_CONTEXT);
								})
								.finally(() => busy.set(busy.value - 1));
						},
					}),
				],
			}),
		]);
	});
});

/** What the conversation's first input said, whoever sent it: what Pi Roam named the session with. */
async function firstSaid(api: RunEndApi, context: Context): Promise<string> {
	let cursor: Parameters<RunEndApi["entries"]>[2];
	do {
		const page = await api.entries({ order: "ascending" }, PAGE, cursor, context);
		const first = page.items.find((entry) => inputAuthor(entry) !== undefined);
		if (first !== undefined) return saidIn(first);
		cursor = page.next;
	} while (cursor !== undefined);
	return "";
}

/** What was said to the agent and what it finally answered, up to entry `last`, oldest first: what a request quotes. */
async function recentTurns(api: RunEndApi, last: EntryId, context: Context): Promise<Turn[]> {
	const turns: Turn[] = [];
	let length = 0;
	let read = 0;
	let cursor: Parameters<RunEndApi["entries"]>[2];
	do {
		const page = await api.entries({ maxEntryId: last, order: "descending" }, PAGE, cursor, context);
		for (const entry of page.items) {
			const turn = turnOf(entry, "anyone");
			if (turn === undefined) continue;
			turns.push(turn);
			length += turn.text.length;
		}
		read += page.items.length;
		cursor = page.next;
	} while (cursor !== undefined && length < RECENT_MAX && read < ENTRIES_MAX);
	return turns.reverse();
}
