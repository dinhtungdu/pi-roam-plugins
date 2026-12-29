// What the page keeps of the reader's in a workspace: which groups of its threads are folded, and the thread they
// just closed, where the focus returns.

import { arr, type SessionId, str } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { coordinatorPlugin } from "./plugin.ts";

const web = plugin(coordinatorPlugin.name);

/** The groups folded in a workspace's threads, per workspace, person and device: at first those done with. */
export const Folded = web.pageSlot<readonly string[]>("folded", {
	initial: ["resolved"],
	stored: { version: 1, schema: arr(str()) },
});

/** The thread closed last in a workspace, until its row has the focus. */
export const ClosedThread = web.pageSlot<SessionId | undefined>("closed-thread", { initial: undefined });
