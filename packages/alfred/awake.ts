// The sessions that work, failed, asked something or answered unseen: how Alfred is, is read from it.
import { anyOf, attention, unread } from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { alfredPlugin } from "./plugin.ts";

export const Awake = alfredPlugin.selection("awake", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working", "failed", "needs-you"), unread(ReadAt, SessionSummary.field("answeredAt"))),
	sort: [{ by: "touchedAt", dir: "desc" }],
});
