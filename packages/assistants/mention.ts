// An assistant as `@` names him: by his session, so that whoever takes a mention knows where he is reached.
import { obj, SessionId, type Static } from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { assistantsPlugin } from "./plugin.ts";

const AssistantSubject = obj({ session: SessionId });
export type AssistantSubject = Static<typeof AssistantSubject>;

export const AssistantMention = defineMentionType(assistantsPlugin.id("assistant"), AssistantSubject);
