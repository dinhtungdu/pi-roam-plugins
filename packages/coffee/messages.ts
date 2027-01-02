// Coffee's texts for Pi's own places: the app's name, and its tools in a place's Settings.
import { coffeePlugin } from "./plugin.ts";

export const messages = coffeePlugin.messages({
	en: {
		app: "Coffee",
		kindTitle: "Coffee",
		toolsNote: "Agents can read Tung's beans, recipes and brews, and add to them.",
		toolsHidden: "Disabled here: agents here and below get no coffee tools.",
		toolRead: "Read beans, recipes and brews",
		toolBean: "Add and change beans",
		toolRecipe: "Add and change recipes",
		toolBrew: "Log brews",
		bags: "Coffee bags",
		recipes: "Coffee recipes",
		cups: "Coffee cups",
	},
});
