// What is shared from another app on a phone, sent to Alfred without opening Pi (the Android app's share sheet, `apps/android`):
//
//   POST /x/tung.assistants/share   { text }, as JSON, signed in as the person: sent to his main conversation as their message
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Http, type HttpRequest, type HttpResponse, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { CAST } from "./cast.ts";
import { MyAssistants } from "./contract.ts";
import { assistantsPlugin } from "./plugin.ts";

export const SHARE_PATH = assistantsPlugin.route("share");
/** As long as a message of Pi's may be, in letters of up to four bytes. */
const MAX = 4 * 1024 * 1024;

export function serveShare(host: Parameters<typeof contribute>[0]): void {
	contribute(host, assistantsPlugin.id("share"), (self) => {
		const runtime = self.registry(ServerRuntime);
		self.contribute(Http, {
			routes: {
				[`POST ${SHARE_PATH}`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = ctx.principal as PiRoamPrincipal | undefined;
						if (principal?.kind !== "person") return { kind: "error", status: 403 };
						const text = textOf(await bodyOf(request));
						if (text === undefined) return { kind: "error", status: 400 };
						const [him] = CAST;
						await runtime.value.host.root(
							async (own) => {
								const { session } = await (await own.get(MyAssistants, {})).call({ character: him.id }, own);
								const held = await own.get(AgentConversation, {
									session: session as SessionId,
									conversation: ROOT_MAIN as ConversationKey,
								});
								await held.submit?.(
									{ parts: [text], whenBusy: "followUp", requestId: `share:${crypto.randomUUID()}` },
									own,
								);
							},
							BACKGROUND_CONTEXT,
							{ principal },
						);
						return { kind: "json", value: {} };
					},
				},
			},
		});
	});
}

async function bodyOf(request: HttpRequest): Promise<string> {
	const chunks: Uint8Array[] = [];
	for await (const chunk of request.body(MAX)) chunks.push(chunk);
	return Buffer.concat(chunks).toString();
}

function textOf(body: string): string | undefined {
	try {
		const { text } = JSON.parse(body) as { text?: unknown };
		return typeof text === "string" && text.trim() !== "" ? text : undefined;
	} catch {
		return undefined;
	}
}
