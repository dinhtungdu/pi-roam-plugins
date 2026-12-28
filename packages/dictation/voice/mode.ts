// Voice mode on a session's worker: while somebody's is on in a conversation, its agent is asked for answers to be read
// aloud. After Mario Zechner's voice mode (worker.ts). Kept in memory on purpose: a page that comes back says it again.
import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitBySessionAccess, defineExtension, section } from "@earendil-works/pi-roam/v1/worker";
import { dictationPlugin } from "../plugin.ts";
import { VoiceMode } from "./names.ts";

/** What the agent is asked for meanwhile. */
export const VOICE_PROMPT = [
	"The person is talking to you by voice: their messages are transcribed speech (expect recognition errors; read them",
	"charitably), but for some they type, and your text replies are read aloud sentence by sentence. Reply in short, plain",
	"spoken sentences: no Markdown, headings, lists, tables, code blocks, URLs or long file paths; say what matters and",
	"offer details on request. Reply in the language they last spoke, English or Vietnamese, and keep a sentence to one",
	"language: each is read by a voice of its language.",
	"When you are about to use tools, first say in one short sentence what you are about to do: the person cannot see",
	"your screen, and silence while you work is confusing. A direct answer needs no announcement.",
	"Stay responsive: when the person talks over you, your run is stopped. Hand anything that takes more than a few",
	"seconds (coding, commands, research, multi-step work) to a subagent with your subagent tools, if you have them:",
	"give it a complete brief and do not wait for it, say in one sentence what you handed off, and end your turn. Do",
	"quick lookups yourself. When the subagent reports, tell the person the outcome briefly.",
].join(" ");

/** How many pages have it on, by conversation. */
const on = new Map<string, Set<object>>();

export function setVoice(conversation: string, page: object, is: boolean): void {
	const pages = on.get(conversation) ?? new Set();
	if (is) pages.add(page);
	else pages.delete(page);
	if (pages.size > 0) on.set(conversation, pages);
	else on.delete(conversation);
}

export const voiceSection = (conversation: string) => (on.has(conversation) ? VOICE_PROMPT : undefined);

export const voiceExtension = defineExtension({
	name: dictationPlugin.id("voice"),
	sections: [section("voice", ({ conversationId }) => voiceSection(String(conversationId)))],
});

export function serveVoiceMode(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		VoiceMode,
		({ conversation }, _principal, _admitted, self) => {
			const page = {};
			const is = self.writable(false);
			self.open(
				async () => page,
				() => setVoice(conversation, page, false),
			);
			return {
				on: () => self.derive([is], ([value]) => value),
				set: async ({ on: next }) => {
					setVoice(conversation, page, next);
					is.set(next);
					return null;
				},
			};
		},
		{ admit: admitBySessionAccess(VoiceMode) },
	);
}
