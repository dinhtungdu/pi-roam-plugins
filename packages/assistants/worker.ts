// An assistant in his own session: who he is, what the person looks at now, and the calls that wait for a yes.
import {
	type Context,
	contribute,
	defineFacet,
	type JsonValue,
	type RequestId,
	reportError,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	defineExtension,
	hook,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	section,
	ToolTask,
	WorkerRuntime,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionSettings, shownText } from "@earendil-works/pi-roam/v1/worker/harness";
import { asksFirst } from "./asks-first.ts";
import { characterOf } from "./cast.ts";
import { MayI, Whose } from "./contract.ts";
import { lookingAt, persona } from "./persona.ts";
import { assistantsPlugin } from "./plugin.ts";

export default defineFacet((host) => {
	contribute(host, assistantsPlugin.id("himself"), (self) => {
		const settings = self.registry(SessionSettings);
		const runtime = self.registry(WorkerRuntime);
		const whose = (context: Context) =>
			chord(async (ctx) => (await ctx.get(Whose, { session: runtime.value.session })).now({}, ctx), context);
		/** `text` of whose it is, for the main conversation: a subagent of his is not him. */
		const told = (key: string, text: (now: Awaited<ReturnType<typeof whose>>) => string | undefined) =>
			section(key, async ({ conversationId, shown }, context) => {
				const now = settings.value;
				if (!now?.known) return shownText(shown, key);
				if (now.main !== conversationKey(conversationId)) return undefined;
				try {
					return text(await whose(context));
				} catch (error) {
					// Not heard now: what was said last stands.
					reportError("assistants: whose session it is", error);
					return shownText(shown, key);
				}
			});
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: assistantsPlugin.id("himself"),
				sections: [
					told("assistant", ({ character }) => {
						const him = characterOf(character);
						return him === undefined ? undefined : persona(him);
					}),
					told("looking_at", ({ looking }) => (looking === null ? undefined : lookingAt(looking))),
				],
				hooks: [asksIn(async (context) => (await whose(context)).character !== "")],
			}),
		]);
	});
});

type Asked = { readonly request: RequestId; readonly what: string };
const ASKED = assistantsPlugin.id("asked");
const WHAT_MAX = 20_000;

/** Holds a call until the person said yes to exactly that (Pi's recipe "I want a person to approve an agent's tool call"). */
const asksIn = (isHis: (context: Context) => Promise<boolean>) =>
	hook(ToolTask, {
		beforeTool: async (call, api, context) => {
			const what = asksFirst(call.name, call.arguments as Record<string, unknown>);
			const asked = await api.memo<Asked>(ASKED, context);
			if (what === undefined && asked === undefined) return undefined;
			if (asked === undefined && !(await isHis(context))) return undefined;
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
