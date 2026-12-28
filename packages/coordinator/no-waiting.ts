// What keeps the coordinator free to talk: a call that would hold it until a subagent answers is refused, as people's
// messages would wait with it.

import { agentTool } from "@earendil-works/pi-roam/v1";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";

const HOLDING: ReadonlySet<string> = new Set(["spawn", "send"].map((verb) => agentTool(SubagentToolsKind.name, verb)));

/** Why such a call is refused, and what to do instead. */
export const NO_WAITING =
	"coordinator: you never wait for a subagent, because people's messages would wait too. Make the same call without " +
	"`wait`, `once` and `schema`, then end your turn: its answer reaches you as a message.";

/** Whether call `name` with `args` holds its caller until a subagent answers. */
export function holds(name: string, args: Readonly<Record<string, unknown>>): boolean {
	return HOLDING.has(name) && (args.wait === true || args.once === true);
}
