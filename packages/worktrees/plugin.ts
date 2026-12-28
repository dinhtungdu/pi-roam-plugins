// The maker of the plugin's names, in a module of its own so every file declaring one imports it without a cycle.
import { plugin } from "@earendil-works/pi-roam/v1";

export const worktreesPlugin = plugin("tung.worktrees");

/** Its actions on a pill over the message box, the same on the server and the page. */
export const LAND_AWAY = worktreesPlugin.id("land-away");
export const SEND = worktreesPlugin.id("send");
export const LAND = worktreesPlugin.id("land");
export const PULL = worktreesPlugin.id("pull");
