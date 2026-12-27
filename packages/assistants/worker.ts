// An assistant in his own session: who he is, what the person looks at now, and the calls that wait for a yes.
import { defineFacet, type JsonValue, type RequestId, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	hook,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	ToolTask,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { asksFirst } from "./asks-first.ts";
import { characterOf } from "./cast.ts";
import { AssistantKind, MayI } from "./contract.ts";
import { lookingAt, persona } from "./persona.ts";
import { assistantsPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, AssistantKind, (things, { agent }) => {
		// Only one living in the session itself.
		const his = things.find(({ depth }) => depth === 0);
		if (his === undefined) return {};
		// A subagent of his is not him.
		const isHim = (conversation: Parameters<typeof conversationKey>[0]) =>
			agent.main.value === conversationKey(conversation);
		return {
			prompt: [
				{
					key: "assistant",
					render: ({ conversationId }) => {
						const him = characterOf(withTicks(his.ref, "read")?.character.value ?? "");
						return him === undefined || !isHim(conversationId) ? undefined : persona(him);
					},
				},
				{
					key: "looking_at",
					render: ({ conversationId }) => {
						const looking = withTicks(his.ref, "read")?.looking.value;
						return !isHim(conversationId) || !looking ? undefined : lookingAt(looking);
					},
				},
			],
			hooks: [ASKS],
		};
	});
});

type Asked = { readonly request: RequestId; readonly what: string };
const ASKED = assistantsPlugin.id("asked");
const WHAT_MAX = 20_000;

/** Holds a call until the person said yes to exactly that (Pi's recipe "I want a person to approve an agent's tool call"). */
const ASKS = hook(ToolTask, {
	beforeTool: async (call, api, context) => {
		const what = asksFirst(call.name, call.arguments as Record<string, unknown>);
		const asked = await api.memo<Asked>(ASKED, context);
		if (what === undefined && asked === undefined) return undefined;
		if (what === undefined || (asked !== undefined && asked.what !== what))
			return { block: "The call changed after the person was asked about it." };
		if (what.length > WHAT_MAX)
			return { block: "This is too long to show the person whole: do it in smaller steps." };
		const settled = asked === undefined ? undefined : await api.readSignal(RequestSettled, asked.request, context);
		if (settled?.kind === "value")
			return isYes(settled.value) ? undefined : { block: "The person said no. Don't try it another way." };
		const gated = { conversationId: api.conversationId, callId: call.id, taskId: api.taskId };
		let receipt: Awaited<ReturnType<typeof raiseAsAgents>>;
		try {
			receipt = await raiseAsAgents(
				MayI,
				{ input: { what }, why: "It deletes something or reaches other people." },
				withRequestInvocation(gated, context),
			);
		} catch (error) {
			if (asked === undefined) throw error;
			return { sleep: { signals: [RequestSettled.key(asked.request)] } };
		}
		if (asked === undefined) await api.memo<Asked>(ASKED, { request: receipt.request, what }, context);
		if (receipt.status !== "open" && receipt.status !== "resolved")
			return { block: "The person wasn't there to ask." };
		return { sleep: { signals: [RequestSettled.key(receipt.request)] } };
	},
});

function isYes({ status, result }: RequestSettledValue): boolean {
	const answer: JsonValue | undefined = result;
	return (
		status === "resolved" &&
		typeof answer === "object" &&
		answer !== null &&
		"allow" in answer &&
		answer.allow === true
	);
}
