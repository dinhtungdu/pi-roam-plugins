// The words an agent is given about where it works: the project's own folder, or a worktree.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { Worktree } from "./contract.ts";
import { placeIn } from "./layout.ts";

/** The agent's tools, as a script calls them. */
export const TOOLS = {
	begin: agentTool(Worktree.name, "begin"),
	update: agentTool(Worktree.name, "update"),
	land: agentTool(Worktree.name, "land"),
} as const;

/**
 * What the agent working in `folder` is told of its worktree; `undefined` outside one of this plugin's. `main`: it is the
 * session's main agent, which has the tools; a subagent hasn't.
 */
export function told(folder: string, main: boolean): string | undefined {
	const place = placeIn(folder);
	if (place === undefined) return undefined;
	const { root, branch } = place;
	const here = `You work in a git worktree of ${root}, on the branch ${branch}: a copy of the project that is this session's alone, with \
its dependencies installed. Stay in it: never change files in ${root}, where others work. Commit on this branch.`;
	if (!main) return `${here} Bringing the commits to the main branch is the session's main agent's to do, not yours.`;
	return `${here} The person puts your commits on the main branch, or in a pull request, with a button, so don't merge or push them, or \
open a pull request, unless they, or the project's own instructions, ask you to. Then commit and call \`${TOOLS.land}\` in a script: it does \
what the button does, on top of the newest main branch and never forced.`;
}

/** What the main agent is told in the project's own folder. */
export const BEFORE = `You work in the project's own folder, where other sessions work too. Before you change files in it, move this session \
into a copy of its own with \`${TOOLS.begin}\` in a script, unless the person wants the change right here.`;
