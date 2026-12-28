// The texts people read.

import type { About } from "./long.ts";
import { limitsPlugin } from "./plugin.ts";

const DOES: Readonly<Record<About, string>> = {
	tests: "Runs tests",
	checks: "Checks the code",
	builds: "Builds",
	installs: "Installs",
	searches: "Searches",
	downloads: "Downloads",
	waits: "Waits",
	command: "Runs a command",
};

export const messages = limitsPlugin.messages({
	en: {
		runs: (about: About, minutes: number) => `${DOES[about]}, ${minutes} min`,
		gaveUp: "The model didn't answer twice. Send a message to go on.",
	},
});
