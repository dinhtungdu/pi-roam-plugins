// The agent's four tools on a session's worker, and the word that a turn ended, with which the app it began ends too.
import {
	agentTool,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	contribute,
	defineFacet,
	described,
	nullable,
	obj,
	opt,
	type Reference,
	reportError,
	untilAborted,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { defineExtension, GenerationTask, hook, WorkerBusy, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	HarnessPlugins,
	switchedTools,
	switchesTools,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentDrive, AppTools, Begin, Found, Run, Started, Steps, SWITCHES, Used } from "./contract.ts";
import { drivePlugin } from "./plugin.ts";

const DESCRIPTION =
	"Use an app: start the project's own app apart from everything else and use it as a person does (pages, command lines, services, libraries), with a picture of each step and a film. For seeing for yourself that something works, or fails.";
const INSTRUCTIONS = [
	"Order: `find` once, `start`, `use` as often as needed, `stop`. An app ends with your turn, after 10 minutes without a step, and with `stop`; only one runs on a machine at a time.",
	"It runs in a throwaway copy of your files as they are at `start` (or of a commit, with `at`): after a change, start again. What the project has installed (`.venv/bin`, `node_modules/.bin`) comes along and is called by its name. No internet, none of the person's settings, keys or data, no other program of the machine. Make up what it needs, in `prepare` and `env`. What needs a real account, a payment, a message to someone or a real device can't be tried here: say so instead of trying another way.",
	"Say things as they stand on the screen: names, not selectors. `screen` lists what is there now.",
	"To show a bug: `start` with `at` a commit that has it, do the steps, `stop`; then the same steps on the files as they are.",
].join("\n");
const STEPS = [
	"Does steps in turn at the app that runs, up to the first that can't be done, and answers each: `did`, `ok` or `why` not, what `appeared` and `went` on the screen, what happened `under` it (requests, errors, the app's log), and the `picture`'s path (read it to see it). `screen`: all that stands there now.",
	'Page: {go: "/path"|"back"|"reload"}, {press: name, in?, nth?, role?, hold?}, {type, into?, instead?}, {keys: "Enter"|"Shift+Tab"|"Meta+k"}, {choose, from}, {scroll: "down"|"up"|"top"|"bottom"|name}, {show: "phone"|"desktop"|"light"|"dark"}, {answer: true|false|text} to a question over the page. `in`: words beside the one meant, where several have its name. `instead` replaces what a field holds.',
	'Command line and library: {run: "command"}, then {type} ("\\n" is Enter) and {keys} while a program asks back; {write: file, text}, such as a small script that uses the library.',
	'Service: {request: "/path", method?, headers?, body?}.',
	'Everywhere: {wait: words, gone?, seconds?} for what should come; {look: "log"}, {look: "files"|"file", at}, {look: "rows", at: "a SQLite file", query} underneath, read only.',
].join("\n");

export default defineFacet((host, self) => {
	switchesTools(self, AppTools, {
		description: DESCRIPTION,
		instructions: INSTRUCTIONS,
		names: SWITCHES,
		seed: "Use an app",
	});
	contribute(host, drivePlugin.id("agent"), (part) => {
		const runtime = part.registry(WorkerRuntime);
		const busy = part.writable(0);
		part.contribute(WorkerBusy, busy);
		const drive = <T>(
			does: (drive: Reference<typeof AgentDrive>, ctx: Context) => Promise<T>,
			context: Context,
		): Promise<T> => {
			const { session, host: worker } = runtime.value;
			return worker.root(async (ctx) => does(await ctx.get(AgentDrive, { session }), ctx), context);
		};
		/** The conversation whose app goes on, and what lets go of it. */
		let held: { readonly conversation: ConversationKey; readonly let: AbortController } | undefined;
		const release = () => {
			held?.let.abort();
			held = undefined;
		};
		/** Holds the server's side while the app goes on: with this worker gone, that one ends it. */
		const hold = (conversation: ConversationKey) => {
			release();
			const one = { conversation, let: new AbortController() };
			held = one;
			void drive((_drive, ctx) => untilAborted(ctx), withAbortSignal(one.let.signal, BACKGROUND_CONTEXT)).catch(
				(error: unknown) => {
					if (!one.let.signal.aborted) reportError("drive: holding an app", error);
				},
			);
		};
		part.open(async () => undefined, release);

		switchedTools(part, AppTools, [
			defineTool({
				name: agentTool(AppTools.name, "find"),
				description:
					"How this project starts and what a person touches of it: `worked`, the plan that last did; `plans` its files suggest, with where each is from; `says`, what its README and container files say; `first`, what has to be there before or can't be tried; `missing` on this machine. Changes nothing.",
				parameters: obj({}),
				structuredOutputSchema: Found,
				replay: "safe",
				execute: async (_args, _api, context) => answered(await drive((one, ctx) => one.find({}, ctx), context)),
			}),
			defineTool({
				name: agentTool(AppTools.name, "start"),
				description:
					"Starts the project's app in a throwaway copy, on a port of its own, and answers once it can be used: `doctor` says what runs, from which commit with how many changed files, and what it was kept from; `screen` what stands there. Without a `plan`: what worked last here, else the likeliest. `failed`: why, with the app's last words; mend the plan and try again, three times at most. A running app of this session ends first.",
				parameters: Begin,
				structuredOutputSchema: Started,
				execute: async (begin, api, context) => {
					const conversation = conversationKey(api.conversationId);
					hold(conversation);
					try {
						const started = await drive((one, ctx) => one.start({ conversation, begin }, ctx), context);
						if (started.kind !== "ready") release();
						return answered(started);
					} catch (error) {
						release();
						throw error;
					}
				},
			}),
			defineTool({
				name: agentTool(AppTools.name, "use"),
				description: STEPS,
				parameters: obj({ steps: Steps }),
				structuredOutputSchema: Used,
				execute: async ({ steps }, _api, context) =>
					answered(await drive((one, ctx) => one.use({ steps }, ctx), context)),
			}),
			defineTool({
				name: agentTool(AppTools.name, "stop"),
				description:
					"Ends the app and clears away all of it, and answers the whole run: its `steps` with their pictures, the `film` (an mp4's path), and `over.left`, the processes still there, which is 0. The files are kept for two weeks.",
				parameters: obj({
					brief: opt(described(bool(), "Leave the steps out of the answer, as you have them already")),
				}),
				structuredOutputSchema: nullable(Run),
				execute: async ({ brief = false }, _api, context) => {
					const run = await drive((one, ctx) => one.stop({}, ctx), context);
					release();
					return answered(run !== null && brief ? { ...run, steps: [] } : run);
				},
			}),
		]);
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: drivePlugin.id("turns"),
				hooks: [
					hook(GenerationTask, {
						onRunEnd: (_end, api) => {
							const conversation = conversationKey(api.conversationId);
							if (held?.conversation !== conversation) return;
							busy.set(busy.value + 1);
							void drive((one, ctx) => one.ended({ conversation }, ctx), BACKGROUND_CONTEXT)
								.catch((error: unknown) => reportError("drive: ending an app with its turn", error))
								.finally(() => {
									release();
									busy.set(busy.value - 1);
								});
						},
					}),
				],
			}),
		]);
	});
});
