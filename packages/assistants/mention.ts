// An assistant as `@` names him: by his session, so that whoever takes a mention knows where he is reached. And a screen an
// app shows, attached to a question about it.
import { obj, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { assistantsPlugin } from "./plugin.ts";

const AssistantSubject = obj({ session: SessionId });
export type AssistantSubject = Static<typeof AssistantSubject>;

export const AssistantMention = defineMentionType(assistantsPlugin.id("assistant"), AssistantSubject);

/** What an app's screen showed when someone asked about it: its name, a line of what is on it, and its address. */
export const ScreenSubject = obj({ title: str({ max: 120 }), line: str({ max: 2_000 }), address: str({ max: 2_000 }) });
export type ScreenSubject = Static<typeof ScreenSubject>;

/** A screen, as a chip in a message box: put there by `AskAssistant`, never typed. */
export const ScreenMention = defineMentionType(assistantsPlugin.id("screen"), ScreenSubject);
