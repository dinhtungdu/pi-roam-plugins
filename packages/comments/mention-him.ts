// A copy of the component `MentionAssistant` in packages/assistants/mention-him.ts, as a plugin's build takes nothing from a folder beside it:
// the assistant, to be mentioned by one press.
import type { MentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";

/** Draws nothing without Assistants, and until he was first called. A plugin names it by a copy of this line. */
export const MentionAssistant = plugin("tung.assistants").component<{
	readonly children: (him: { readonly name: string; readonly mention: MentionPart }) => ReactNode;
}>("mention");
