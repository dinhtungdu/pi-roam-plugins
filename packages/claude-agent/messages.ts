// The texts people read.
import { claudePlugin } from "./plugin.ts";
import { SIGN_IN } from "./trouble.ts";

export const messages = claudePlugin.messages({
	en: {
		title: "Claude Agent SDK",
		missing: "Claude Code isn't installed",
		missingHow: "Install it from claude.com/claude-code, then run this to sign in.",
		signedOut: "Claude Code isn't signed in",
		signedOutHow: "Run this in a terminal on Pi's machine.",
		plan: (name: string) => `Signed in with your Claude ${name} plan`,
		planUnnamed: "Signed in with your Claude plan",
		byUse: "Signed in, billed by use",
		command: SIGN_IN,
		first: "First sign in to Claude Code",
		copy: "Copy the command",
		copied: "Copied",
		what: "Only your own sessions can use it.",
		planCost: "Your plan isn't billed for the costs Pi shows, but they count towards its limits.",
		ownersOnly: "Only an owner of this Pi can add this. It uses the sign-in on Pi's machine.",
		othersHere: "Others can write in this session, so Claude Agent SDK won't answer here. Choose another model.",
		signInThere: `To sign in, run “${SIGN_IN}” in a terminal on Pi's machine.`,
		noList: "Pi can't fetch a model list here.",
		listFailed: "Couldn't update the model list. Using the last one.",
	},
});
