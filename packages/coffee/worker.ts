// The agents' coffee tools, behind code mode as `tung__coffee__tools`, each while its switch is on in the nearest Coffee
// tools thing (seeded in Pi, so every session has them). Each call holds the server's collection for its call.
import {
	agentTool,
	type Ctx,
	defineFacet,
	described,
	int,
	obj,
	opt,
	type PiRoamPrincipal,
	str,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import { adviceFor } from "./advice.ts";
import { BeanChange, BrewChange, Coffee, CoffeeToolsKind, Collection, RecipeChange, SWITCHES } from "./contract.ts";
import { BeanMention, BrewMention, RecipeMention, type RecordSubject } from "./mentions.ts";

const Saved = obj({ id: str() });
const Logged = obj({ id: str(), change: str(), why: str() });

const DESCRIPTION =
	"Coffee: Tung's home coffee beans, espresso and pour-over recipes and brew log; read them, add or change them.";
const INSTRUCTIONS =
	'Ids come from read. A number nobody knows is 0, a text "". Grams for dose and out, seconds for time, °C for temp. ' +
	"method is espresso or pour. A change with id changes only the fields given.";

const name = (tool: string) => agentTool(CoffeeToolsKind.name, tool);
const tools = [
	defineTool({
		name: name("read"),
		description:
			"Reads Tung's coffee: beans (newest first, with roast date and tasting notes), recipes, and brews with what " +
			"each tasted like. `bean` narrows brews to one bean; `brews` caps how many, 30 by default.",
		parameters: obj({
			bean: opt(described(str(), "A bean's id: only its brews.")),
			brews: opt(described(int({ min: 1, max: 2000 }), "How many brews at most, newest first.")),
		}),
		structuredOutputSchema: Collection,
		replay: "safe",
		execute: async ({ bean, brews }, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const all = await (await ctx.get(Coffee, {})).everything({}, ctx);
					const mine = all.brews.filter((brew) => bean === undefined || brew.bean === bean);
					return { beans: all.beans, recipes: all.recipes, brews: mine.slice(0, brews ?? 30) };
				}, context),
			),
	}),
	defineTool({
		name: name("save_bean"),
		description: "Adds a bean (without id) or changes one. roasted is YYYY-MM-DD; finished hides it from the shelf.",
		parameters: BeanChange,
		structuredOutputSchema: Saved,
		execute: async (change, _api, context) =>
			answered(await chord(async (ctx) => (await ctx.get(Coffee, {})).saveBean(change, ctx), context)),
	}),
	defineTool({
		name: name("save_recipe"),
		description:
			"Adds a recipe (without id) or changes one: an espresso profile (dose, out, time, temp, grind, profile) or a " +
			"pour over (dose, out, time, temp, grind, steps one pour a line). `machine` is a Lita key's profile as JSON, as read() " +
			"shows the 'Lita key' recipes: { key, weightMode, variablePressure, totalFlow, totalWeight, stages: [{ seconds, " +
			"pressure, flow, wait, byFlow }] }, up to 10 stages, 12 bar, 10 mL/s. Saving it changes only Coffee: Tung sends it " +
			"to the machine himself.",
		parameters: RecipeChange,
		structuredOutputSchema: Saved,
		execute: async (change, _api, context) =>
			answered(await chord(async (ctx) => (await ctx.get(Coffee, {})).saveRecipe(change, ctx), context)),
	}),
	defineTool({
		name: name("log_brew"),
		description:
			"Logs a shot or pour over (without id), or changes one. taste is words by commas (sour, bitter, thin, strong, " +
			"harsh, sweet, balanced); or x (-1 sour to 1 bitter) and y (-1 weak to 1 strong) with tasted: true, as the app's compass gives them; flavors by commas from the tasting wheel (Berry, Cocoa, Brown sugar…); rating 1–5. `at` (epoch ms) dates an old one. Answers the id and the one change " +
			"for the next brew, with why, as the app shows it.",
		parameters: BrewChange,
		structuredOutputSchema: Logged,
		execute: async (change, _api, context) =>
			answered(
				await chord(async (ctx) => {
					const coffee = await ctx.get(Coffee, {});
					const { id } = await coffee.saveBrew(change, ctx);
					const all = await coffee.everything({}, ctx);
					const brew = all.brews.find((each) => each.id === id);
					if (brew === undefined) return { id, change: "", why: "" };
					return {
						id,
						...adviceFor(
							brew,
							all.recipes.find((each) => each.id === brew.recipe),
						),
					};
				}, context),
			),
	}),
];

/** A record a chip names, read now for the agent: its fields and id, material only. */
export const expander = (part: "beans" | "recipes" | "brews", what: string) => ({
	ids: ({ id }: RecordSubject) => [[`${what}_id`, id]] as [string, string][],
	available: () => ({ kind: "readable" }) as const,
	expand: async ({ id }: RecordSubject, _at: unknown, _budget: unknown, ctx: Ctx<PiRoamPrincipal>) => {
		const all = await (await ctx.get(Coffee, {})).everything({}, ctx);
		const found = (all[part] as readonly { id: string }[]).find((each) => each.id === id);
		if (found === undefined) return { kind: "unavailable", reason: `that ${what} is no longer in Coffee` } as const;
		const { photo: _photo, reading: _reading, ...fields } = found as Record<string, unknown>;
		return {
			kind: "expanded",
			attributes: [
				["note", `a ${what} in Tung's Coffee app, as it is now (tung__coffee__tools reads and changes it)`],
			],
			content: [{ type: "text", text: JSON.stringify(fields).replaceAll("<", "‹") }],
		} as const;
	},
});

export default defineFacet((_host, self) => {
	mentionExpander(self, BeanMention, expander("beans", "bean"));
	mentionExpander(self, RecipeMention, expander("recipes", "recipe"));
	mentionExpander(self, BrewMention, expander("brews", "brew"));
	switchedTools(self, CoffeeToolsKind, tools);
	switchesTools(self, CoffeeToolsKind, {
		description: DESCRIPTION,
		instructions: INSTRUCTIONS,
		names: SWITCHES,
		seed: "Coffee",
	});
});
