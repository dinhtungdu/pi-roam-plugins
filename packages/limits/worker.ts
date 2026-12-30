// Every bash command of every agent of a session, its subagents' and its scripts' too, runs with a limit, and what it
// started ends with it. By Pi's own hooks around a tool's call, so nothing rests on a model remembering it.
import { type Context, contribute, defineFacet, reportError } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	defineExtension,
	type ExecutionEnv,
	GenerationTask,
	hook,
	section,
	ToolTask,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { Guard } from "./guard.ts";
import { limitsPlugin } from "./plugin.ts";
import { marked } from "./processes.ts";
import { ended, TOLD, verdictOn } from "./rules.ts";
import { Runs } from "./runs.ts";
import { OVERTIME } from "./silence.ts";

const BASH = "bash";
/** How Pi says that a command's time was up. */
const TIMED_OUT = /^Command timed out after /;

export default defineFacet((host) => {
	contribute(host, limitsPlugin.id("commands"), (self) => {
		const harness = self.registry(SessionHarness);
		const settings = self.registry(SessionSettings);
		const guard = new Guard();
		const calls = new Map<string, { readonly mark: string; readonly seconds: number; readonly from: number }>();
		const runs = new Runs(() => harness.value, {
			isMain: (id) => {
				const now = settings.value;
				return now?.known === true && now.main === conversationKey(id);
			},
			overdue: (task) => {
				const one = calls.get(String(task));
				return one !== undefined && Date.now() - one.from > one.seconds * 1_000 + OVERTIME;
			},
			endCommands: () => guard.endAll(),
		});
		self.open(
			async () => runs,
			(open) => {
				open.close();
				guard.close();
			},
		);

		const envOf = async (
			conversation: Parameters<typeof conversationKey>[0],
			context: Context,
		): Promise<ExecutionEnv | undefined> => {
			const open = harness.value;
			const at = await open?.location(conversationKey(conversation), context);
			return at === undefined ? undefined : open?.env(at, context);
		};

		self.contribute(HarnessPlugins, [
			defineExtension({
				name: limitsPlugin.id("commands"),
				sections: [
					section("command-limits", async ({ conversationId }) => {
						// Before all else a request needs, such as a summary of what came before.
						runs.goes(conversationId);
						return TOLD;
					}),
				],
				hooks: [
					hook(GenerationTask, {
						beforeRequest: (_request, api) => {
							runs.goes(api.conversationId);
							return undefined;
						},
						afterResponse: ({ stopReason }, api) => {
							if (stopReason !== "aborted" && stopReason !== "error") runs.answered(api.conversationId);
						},
						onRunEnd: (_end, api) => runs.over(api.conversationId),
					}),
					hook(ToolTask, {
						beforeTool: async (call, api, context) => {
							if (call.name !== BASH || typeof call.arguments.command !== "string") return undefined;
							const verdict = verdictOn(call.arguments.timeout);
							if (verdict.kind === "refused") return { block: verdict.why };
							const { seconds } = verdict;
							const mark = `limit:${crypto.randomUUID()}`;
							calls.set(String(api.taskId), { mark, seconds, from: Date.now() });
							const env = envOf(api.conversationId, context).catch((error: unknown) => {
								reportError("limits: reaching the machine", error);
								return undefined;
							});
							guard.watch(mark, seconds, env);
							return {
								arguments: {
									...call.arguments,
									command: marked(call.arguments.command, mark),
									timeout: seconds,
								},
							};
						},
						afterTool: async (_call, result, api) => {
							const id = String(api.taskId);
							const hung = runs.why.get(Number(api.taskId));
							runs.why.delete(Number(api.taskId));
							const one = calls.get(id);
							if (one === undefined)
								return hung === undefined
									? undefined
									: {
											...result,
											isError: true,
											diagnostics: [
												...(result.diagnostics ?? []),
												{ severity: "error", code: "limit", message: hung },
											],
										};
							calls.delete(id);
							const notes = result.diagnostics ?? [];
							const isOver = notes.some(({ message }) => TIMED_OUT.test(message));
							const isStopped = notes.some(({ code }) => code === "aborted" || code === "abandoned");
							if (!isOver && !isStopped) {
								guard.done(one.mark);
								return undefined;
							}
							const left = await guard.end(one.mark);
							if (!isOver) return undefined;
							const message = ended(one.seconds, left);
							return {
								...result,
								diagnostics: [...notes, { severity: "warn", code: "limit", message }],
							};
						},
					}),
				],
			}),
		]);
	});
});
