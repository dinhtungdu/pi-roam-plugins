// What the agent is told of where it works, and its tools. In a worktree: that its work goes to the main branch by a press
// of the person's; read off the folder's own path, so it holds for a subagent sent there too. In the project's own folder,
// where that is a repository: that it can have a copy of its own.
import { agentKind, type Context, contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { defineExtension, type ExecutionEnv, section, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { Worktree } from "./contract.ts";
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
		return begun.ok && begun.value;
	}
	return false;
}

export default defineFacet((host) => {
	contribute(host, worktreesPlugin.id("agent"), (part) => {
		const runtime = part.registry(WorkerRuntime);
		const settings = part.registry(SessionSettings);
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: worktreesPlugin.id("told"),
				namespace: {
					name: agentKind(Worktree.name),
					description:
						"Worktree: move this session into its own copy of the project, bring in what's new, put the work on the main branch.",
				},
				tools: agentTools(() => runtime.value.session),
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
