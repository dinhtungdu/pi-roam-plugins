// The agents' make tool, where a place's switches leave it on: a coordinated workspace, made as the agents right below a
// place where they may make one, so someone can ask for it instead of clicking it.

import {
	agentTool,
	bool,
	type Ctx,
	obj,
	opt,
	type PiRoamPrincipal,
	SessionId,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { LocationChoiceInput } from "@earendil-works/pi-roam/v1/sessions";
import { chord, raiseAsAgents } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	MAKER_NOTE,
	makeWorkspaceAsAgents,
	type SessionObjects,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { CoordinatedWorkspace, Goal, GrowRequest } from "./contract.ts";

/** `make`: a coordinated workspace. `here`: the session's own objects, known once its harness gives parts. */
export function makeTool(here: () => SessionObjects["here"] | undefined) {
	return defineTool({
		name: agentTool(CoordinatedWorkspace.name, "make"),
		description:
			`Makes a coordinator right below a place (${WORKSPACE_FROM}): people write to it in one conversation and it ` +
			"starts a thread for each piece of work. `goal` what the work is for, in the person's words; `location` where " +
			'its sessions work: `{ kind: "folder", location: { machine, folder } }`, or `{ kind: "scratch", machine }`, a ' +
			"new empty folder of its own (that one when left out, but in a project the project's folder); `private: true` hides it from people " +
			"above. Answers `{ workspace }`. With `from`, a session whose work outgrew it (when the person asks to make " +
			"this session a project or a coordinator, or turn it into one: your own, with `workspace` this session's place " +
			"and its name), it asks the person instead, on a card whose Make makes it with their rights: the session moves " +
			"in as the first thread, writes the coordinator a handover and the coordinator starts from that; `goal`, " +
			"`location` and `private` aren't used then. Answers `{ asked }` at once: tell the person in a line to press Make " +
			`on the card. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: WorkspaceId,
			name: str({ min: 1, max: 200 }),
			goal: opt(Goal),
			location: opt(LocationChoiceInput),
			private: opt(bool()),
			from: opt(SessionId),
		}),
		structuredOutputSchema: obj({ workspace: opt(WorkspaceId), asked: opt(str()) }),
		execute: async ({ workspace, name, from, ...input }, _api, context) => {
			if (from !== undefined) {
				const why = "This session's work has outgrown it: made a project, it goes on there with threads.";
				const input = { session: from, parent: workspace, name };
				return answered({ asked: (await raiseAsAgents(GrowRequest, { input, why }, context)).request });
			}
			const at = here();
			if (at === undefined) throw new Error("coordinator: this session isn't ready yet, try again");
			const make = (ctx: Ctx<PiRoamPrincipal>) =>
				makeWorkspaceAsAgents(at, workspace, CoordinatedWorkspace, { name, input }, ctx);
			return answered({ workspace: await chord(make, context) });
		},
	});
}
