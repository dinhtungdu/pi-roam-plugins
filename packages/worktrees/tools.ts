// The agent's tools: moving its session into a worktree in the middle of its work, bringing in what is new, and putting
// the work where it goes. The server does it, by the same rules as the person's button.
import {
	arr,
	type Context,
	type Ctx,
	described,
	obj,
	opt,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { type AgentLandAnswer, AgentWorktree, type Moved } from "./contract.ts";
import { inEnglish, messages } from "./messages.ts";
import { TOOLS } from "./told.ts";

/** How many files an answer names. */
const NAMED = 30;
const listed = (files: readonly string[]) =>
	files.length > NAMED ? `${files.slice(0, NAMED).join(", ")} and ${files.length - NAMED} more` : files.join(", ");

/** What the agent reads after its move. */
export function movedWords({ folder, root, branch, base, fresh, took, away, problem, left }: Moved): string {
	return [
		fresh
			? `This session works in its own copy now: ${folder}, on the branch ${branch}, from what ${base} has committed in ${root}, with its dependencies. Your next call runs there; paths into ${root} still lead to the project's folder.`
			: `This session works in its own copy already: ${folder}, on the branch ${branch}.`,
		took.length === 0
			? ""
			: away
				? `Moved here from the project's folder, not committed yet: ${listed(took)}.`
				: `Copied here, not committed yet: ${listed(took)}. They are in the project's folder still, as they changed there meanwhile: look before you undo them there.`,
		problem === "" ? "" : `The files you named were not taken along and are where they were. Git: ${problem}`,
		left.length === 0
			? "Nothing uncommitted is left in the project's folder."
			: `Not committed in the project's folder, and not in this copy: ${listed(left)}. If you changed any of these in this session, call ${TOOLS.begin} again with them as \`take\`; leave the others, they are someone else's.`,
	]
		.filter((line) => line !== "")
		.join("\n");
}

const conflictWords = (files: readonly string[]) =>
	`${inEnglish(messages.message("conflict", files.join(", ")))} Rebase this branch onto the newest main branch yourself, keep what both sides meant, check that it still works, then call this again.`;

/** What the agent reads after its work went out. */
export function landedWords(done: AgentLandAnswer, base: string): string {
	switch (done.kind) {
		case "conflict":
			return conflictWords(done.files);
		case "published":
			return `${done.opened ? "Opened" : "Pushed to"} pull request #${done.number}: finished work goes out that way in this project.`;
		case "landed":
			return inEnglish(
				done.pushed
					? messages.message(done.local ? "landed" : "landedApart", done.commits, base)
					: messages.message("landedHere", done.commits, base),
			);
	}
}

export function agentTools(session: () => SessionId) {
	const ask = <T>(
		does: (tree: Reference<typeof AgentWorktree>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
		context: Context,
	): Promise<T> => chord(async (ctx) => does(await ctx.get(AgentWorktree, { session: session() }), ctx), context);
	const said = (text: string) => ({ output: [{ type: "text" as const, text }], structuredOutput: text });
	return [
		defineTool({
			name: TOOLS.begin,
			description:
				"Moves this session into a copy of the project of its own (a git worktree on a new branch, dependencies installed), in the middle of your work: your next call runs there. It starts from what is committed in the project's folder. Answers where it is and what stayed behind uncommitted.",
			scope: "main",
			parameters: obj({
				take: opt(
					described(
						arr(str({ min: 1 }), { max: 500 }),
						"Files or folders you changed in the project's folder in this session and didn't commit: they move along, and the project's folder is as it was before them. Only your own, never what others left there",
					),
				),
			}),
			structuredOutputSchema: str(),
			execute: async ({ take = [] }, _api, context) =>
				said(movedWords(await ask((tree, ctx) => tree.begin({ take: [...take] }, ctx), context))),
		}),
		defineTool({
			name: TOOLS.update,
			description:
				"Puts this copy's commits on top of the newest main branch. Commit first. A conflict changes nothing and names the files.",
			scope: "main",
			parameters: obj({}),
			structuredOutputSchema: str(),
			execute: async (_args, _api, context) => {
				const done = await ask((tree, ctx) => tree.update({}, ctx), context);
				return said(done.kind === "conflict" ? conflictWords(done.files) : inEnglish(messages.message("updated")));
			},
		}),
		defineTool({
			name: TOOLS.land,
			description:
				"Puts this copy's commits where finished work goes in this project, as the person's button does: on top of the newest main branch, pushed, never forced; or in a pull request, where the project works that way. Commit first, and only when the person or the project's instructions want you to push. Runs no tests. A conflict changes nothing and names the files.",
			scope: "main",
			parameters: obj({}),
			structuredOutputSchema: str(),
			execute: async (_args, _api, context) =>
				said(landedWords(await ask((tree, ctx) => tree.land({}, ctx), context), "the main branch")),
		}),
	];
}
