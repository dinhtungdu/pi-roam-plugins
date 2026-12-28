// The texts people read.
import { drivePlugin } from "./plugin.ts";

export const messages = drivePlugin.messages({
	en: {
		kindTitle: "Use an app",
		note: "Agents run the project's app in a temporary copy, with made-up data.",
		hidden: "Disabled here: agents can't run apps here or below.",
		find: "Find out how the project starts",
		start: "Start its app",
		use: "Press, type and look",
		stop: "End it and keep the film",
	},
});
