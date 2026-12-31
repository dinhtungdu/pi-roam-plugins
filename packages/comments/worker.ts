// An agent's side of the comments: the tool that answers in a thread, and, where a run ended without it, its last words as the answer.
import { BACKGROUND_CONTEXT, bool, contribute, defineFacet, obj, reportError, str } from "@earendil-works/pi-roam/v1";
import { drawnInput } from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	defineExtension,
	type EntryRecord,
	GenerationTask,
	hook,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentComments, type CommentData, CommentEntry, TEXT_MAX } from "./contract.ts";
import { commentsPlugin } from "./plugin.ts";
import { REPLY, SPACE } from "./told.ts";

/** How many entries of a run are looked through for comments. */
const PAGE = 100;

export default defineFacet((host) => {
	contribute(host, commentsPlugin.id("agent"), (self) => {
		const runtime = self.registry(WorkerRuntime);
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: commentsPlugin.id("agent"),
				namespace: {
					name: SPACE,
					description: "Comments people leave on a page or document: answer in the thread you were asked in.",
				},
				tools: [
					defineTool({
						name: REPLY,
						description:
							"Answers a comment in its thread beside the page (`thread` from the <comment> block of the message that asked you). Markdown; short.",
						scope: "main",
						parameters: obj({ thread: str({ min: 1 }), text: str({ min: 1, max: TEXT_MAX }) }),
						structuredOutputSchema: bool(),
						execute: async (args, _api, context) =>
							answered(
								await chord(async (ctx) => {
									await (await ctx.get(AgentComments, { session: runtime.value.session })).reply(args, ctx);
									return true;
								}, context),
							),
					}),
				],
				hooks: [
					hook(GenerationTask, {
						onRunEnd: async (end, api, context) => {
							if (end.first === undefined || end.last === undefined) return;
							const query = { minEntryId: end.first, maxEntryId: end.last } as const;
							const { items: first } = await api.entries(
								{ ...query, order: "ascending" },
								PAGE,
								undefined,
								context,
							);
							const threads = first.filter(({ kind }) => kind === CommentEntry.kind).map(threadOf);
							if (threads.length === 0) return;
							const { items: last } = await api.entries(
								{ ...query, order: "descending" },
								PAGE,
								undefined,
								context,
							);
							const text = end.kind === "answered" ? spoken(last).slice(0, TEXT_MAX) : "";
							const { session, host: worker } = runtime.value;
							busy.set(busy.value + 1);
							void worker
								.root(
									async (ctx) => (await ctx.get(AgentComments, { session })).ended({ threads, text }, ctx),
									BACKGROUND_CONTEXT,
								)
								.catch((error: unknown) => reportError("comments: a run's answer to a comment", error))
								.finally(() => busy.set(busy.value - 1));
						},
					}),
				],
			}),
		]);
	});
});

// Cast: only this plugin writes entries of its kind.
const threadOf = (entry: EntryRecord): string => (drawnInput(entry)?.data as CommentData).thread;

/** What the agent said last, of entries the newest first. */
function spoken(entries: readonly EntryRecord[]): string {
	for (const { model } of entries) {
		const message = model?.[0];
		if (message?.role !== "assistant") continue;
		const text = message.content
			.flatMap((part) => (part.type === "text" ? [part.text] : []))
			.join("\n\n")
			.trim();
		if (text !== "") return text;
	}
	return "";
}
