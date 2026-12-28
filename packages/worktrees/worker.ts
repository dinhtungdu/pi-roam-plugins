// What the agent is told of where it works, and its tools. In a worktree: that its work goes to the main branch by a press
// of the person's; read off the folder's own path, so it holds for a subagent sent there too. In the project's own folder,
// where that is a repository: that it can have a copy of its own.
import {
	agentKind,
	BACKGROUND_CONTEXT,
	type Context,
	contribute,
	defineFacet,
	reportError,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	defineExtension,
	type ExecutionEnv,
	GenerationTask,
	hook,
	section,
	WorkerBusy,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentWorktree, Worktree } from "./contract.ts";
import { worktreesPlugin } from "./plugin.ts";
import { BEFORE, told } from "./told.ts";
import { agentTools } from "./tools.ts";

/**
 * Whether the folder is in a repository's main folder with a commit: only there `.git` is a folder, and git writes this file
 * with the first commit. Asked before every request, so no git is run for it.
 */
async function inMainFolder(env: ExecutionEnv, context: Context): Promise<boolean> {
	for (let at = env.cwd; at.startsWith("/") && at !== "/"; at = at.slice(0, at.lastIndexOf("/"))) {
		const git = await env.exists(`${at}/.git`, context);
		if (!git.ok) return false;
		if (!git.value) continue;
		const begun = await env.exists(`${at}/.git/logs/HEAD`, context);
		if (!begun.ok || !begun.value) return false;
		// On a branch as this plugin names them, the folder is a session's own already.
		const head = await env.readTextFile(`${at}/.git/HEAD`, context);
		return !head.ok || !head.value.startsWith("ref: refs/heads/pi/");
	}
	return false;
}

export default defineFacet((host) => {
	contribute(host, worktreesPlugin.id("agent"), (part) => {
		const runtime = part.registry(WorkerRuntime);
		const settings = part.registry(SessionSettings);
		const busy = part.writable(0);
		const closing = new AbortController();
		part.open(
			async () => closing,
			(open) => open.abort(),
		);
		part.contribute(WorkerBusy, busy);
		/** Has the server look how the work stands, now that the agent is through with it. */
		const ended = () => {
			const { session, host: worker } = runtime.value;
			busy.set(busy.value + 1);
			void worker
				.root(
					async (ctx) => (await ctx.get(AgentWorktree, { session })).ended({}, ctx),
					withAbortSignal(closing.signal, BACKGROUND_CONTEXT),
				)
				.catch((error: unknown) => {
					// The server looks to the end, and hourly, whoever is gone.
					if (!closing.signal.aborted) reportError("worktrees: how the work stands after a run", error);
				})
				.finally(() => busy.set(busy.value - 1));
		};
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: worktreesPlugin.id("told"),
				namespace: {
					name: agentKind(Worktree.name),
					description:
						"Worktree: move this session into its own copy of the project, bring in what's new, put the work on the main branch.",
				},
				tools: agentTools(() => runtime.value.session),
				hooks: [
					hook(GenerationTask, {
						onRunEnd: (_end, api) => {
							const now = settings.value;
							if (now?.known && !now.ended && now.main === conversationKey(api.conversationId)) ended();
						},
					}),
				],
				sections: [
					section("worktree", async ({ env, conversationId }, context) => {
						if (env === undefined) return undefined;
						const now = settings.value;
						const main = now?.known === true && now.main === conversationKey(conversationId);
						const own = told(env.cwd, main);
						if (own !== undefined || !main) return own;
						return (await inMainFolder(env, context)) ? BEFORE : undefined;
					}),
				],
			}),
		]);
	});
});
