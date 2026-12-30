// How the sessions of a place work with worktrees: whether new ones start in one, and how finished work goes out. A
// thing of Pi's as its own settings are: the nearest at or above a place counts, and it shows in that place's Settings.
// Data only: every facet imports it.
import { admin, bool, editor, method, obj, opt, type Static, viewer } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { worktreesPlugin } from "./plugin.ts";

export const Settings = obj({
	/** New sessions start in a worktree of their own. */
	on: bool(),
	/** Finished work goes out as a pull request, not straight to the main branch. */
	pulls: bool(),
});
export type Settings = Static<typeof Settings>;

/** What counts where nobody chose. */
export const FIRST: Settings = { on: false, pulls: false };

/** What is given replaces its own, what is left out stays. */
const Change = obj({ on: opt(bool()), pulls: opt(bool()) });
export type Change = Static<typeof Change>;

/** What each is called in Settings. */
export const SETTINGS_NAME = "Worktrees";

/**
 * Whoever may start sessions in a place may choose how they work, as with Pi's session defaults: people at Editor, and
 * an agent only at Admin. One is seeded in Pi; a project gets its own with the first change there.
 */
export const SettingsKind = worktreesPlugin.thing("settings", {
	version: 1,
	make: { atLeast: { people: editor, agents: admin } },
	override: true,
	// It is about the sessions of a place: a session itself has none.
	appliesOnlyBelow: true,
	state: { settings: Settings },
	methods: { change: method(Change) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["settings"], atLeast: viewer },
		edit: {
			label: messages.message("tickEdit"),
			gives: ["read", "change"],
			atLeast: { people: editor, agents: admin },
		},
	},
	input: Change,
	seed: { name: SETTINGS_NAME, input: {} },
});
