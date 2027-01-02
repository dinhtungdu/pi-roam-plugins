// What the page and the agents' tools ask the server for: the beans, the recipes and the brews, one collection for this
// Pi (it is one person's), and the routes for a bean's photo.
//
//   POST /x/tung.coffee/photo?bean=<id>   a photo's bytes (a new bean without `bean`); the bag is read for its fields
//   GET  /x/tung.coffee/photo/<id>        the photo
//
// A number nobody gave is 0, a text "". Grind is a text, as the grinder writes it ("3.3", "33 clicks").
import {
	arr,
	bool,
	int,
	method,
	num,
	type Optional,
	obj,
	oneOf,
	opt,
	type Schema,
	Server,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { switchSchemas, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { coffeePlugin } from "./plugin.ts";

export const CoffeeApp = coffeePlugin.app("app");

export const BrewMethod = oneOf("espresso", "pour");
export type BrewMethod = Static<typeof BrewMethod>;

/** The words of a cup, as the log offers them. Free words are fine too. */
export const TASTES = ["sour", "bitter", "thin", "strong", "harsh", "sweet", "balanced"] as const;

const BEAN = {
	name: str(),
	roaster: str(),
	origin: str(),
	process: str(),
	variety: str(),
	/** "light", "medium", "dark", or the bag's own words. */
	roast: str(),
	/** The roast date, YYYY-MM-DD. */
	roasted: str(),
	/** The tasting notes on the bag. */
	notes: str(),
	/** Grams in the bag. */
	weight: num(),
	price: str(),
	/** Whatever else he wants to remember about it. */
	comment: str(),
	finished: bool(),
};
const RECIPE = {
	method: BrewMethod,
	name: str(),
	dose: num(),
	/** Grams in the cup. */
	out: num(),
	/** Seconds: a shot's time, a pour over's whole brew. */
	time: num(),
	temp: num(),
	grind: str(),
	/** Pressure or flow profile and basket, in words: "9 bar flat, DEX basket". */
	profile: str(),
	/** A pour over's pours, one a line: "0:00 60g". */
	steps: str(),
	note: str(),
	/** A Lita key's profile as JSON (`machine.ts`): what the machine holds, or what to send it. "" for none. */
	machine: str(),
};
const BREW = {
	method: BrewMethod,
	/** The bean's id, or "". */
	bean: str(),
	/** The recipe's id, or "". */
	recipe: str(),
	dose: num(),
	out: num(),
	time: num(),
	temp: num(),
	grind: str(),
	profile: str(),
	steps: str(),
	/** Words of the cup, by commas: "sour, thin". */
	taste: str(),
	/** Where the cup landed on the extraction compass: -1 sour (under) to 1 bitter (over). */
	x: num({ min: -1, max: 1 }),
	/** -1 weak to 1 strong. */
	y: num({ min: -1, max: 1 }),
	/** Whether x and y were given. */
	tasted: bool(),
	/** The flavours picked on the wheel, by commas: "Cocoa, Brown sugar". */
	flavors: str(),
	/** Water through the puck in mL, as the machine measured it; 0 when nothing measured it. */
	volume: num(),
	/** The shot as the machine reported it: JSON of [seconds, bar, mL/s, mL, grams or -1] points; "" for none. */
	trace: str(),
	/** Where it came from: "" by hand, "lita" logged by the machine itself. */
	source: str(),
	/** 1 to 5; 0 unrated. */
	rating: int({ min: 0, max: 5 }),
	note: str(),
};

/** `fields` with each one optional, for a change that names only what it changes. */
function loose<P extends Record<string, Schema<unknown>>>(fields: P): { [K in keyof P]: Optional<P[K]> } {
	return Object.fromEntries(Object.entries(fields).map(([name, schema]) => [name, opt(schema)])) as never;
}

const KEY = { id: str(), at: int() };
/** `photo`: the photo's file id, "" for none. `reading`: the bag is being read. */
export const Bean = obj({ ...KEY, ...BEAN, photo: str(), reading: bool() });
export type Bean = Static<typeof Bean>;
export const Recipe = obj({ ...KEY, ...RECIPE });
export type Recipe = Static<typeof Recipe>;
export const Brew = obj({ ...KEY, ...BREW });
export type Brew = Static<typeof Brew>;

/** A change: with `id` it changes that one's given fields, without it adds one. `at` dates a brew logged later (epoch ms). */
export const BeanChange = obj({ id: opt(str()), ...loose(BEAN) });
export type BeanChange = Static<typeof BeanChange>;
export const RecipeChange = obj({ id: opt(str()), ...loose(RECIPE) });
export type RecipeChange = Static<typeof RecipeChange>;
export const BrewChange = obj({ id: opt(str()), at: opt(int()), ...loose(BREW) });
export type BrewChange = Static<typeof BrewChange>;

export const Collection = obj({ beans: arr(Bean), recipes: arr(Recipe), brews: arr(Brew) });
export type Collection = Static<typeof Collection>;

export const Part = oneOf("bean", "recipe", "brew");

/**
 * The Lita now, as Lita Bridge reports it: when it last reached the machine (`seen`, epoch ms; 0 never), the boilers, the
 * running shot's samples ([seconds, bar, mL/s, mL, grams or -1]), the last shot's file name, the last command's answer, and
 * the scale.
 */
export const LitaNow = obj({
	seen: num(),
	brewTemp: num(),
	steamTemp: num(),
	active: bool(),
	started: num(),
	points: arr(arr(num())),
	last: str(),
	result: str(),
	resultOk: bool(),
	resultAt: num(),
	/** The scale weighing now (its name; "" none), its weight in grams, and when it last said so (epoch ms). */
	scale: str(),
	weight: num(),
	scaleAt: num(),
});
export type LitaNow = Static<typeof LitaNow>;

/** Everything, newest first; the page and a session's worker alike. */
export const Coffee = coffeePlugin.remote("coffee", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { beans: arr(Bean), recipes: arr(Recipe), brews: arr(Brew), lita: LitaNow },
	methods: {
		everything: method(obj({}), Collection),
		saveBean: method(BeanChange, obj({ id: str() })),
		saveRecipe: method(RecipeChange, obj({ id: str() })),
		saveBrew: method(BrewChange, obj({ id: str() })),
		remove: method(obj({ part: Part, id: str() })),
		/** Reads the bean's photo again, filling the fields that are still empty. */
		readBag: method(obj({ id: str() })),
		/**
		 * Starts or stops a shot on the Lita. A person's alone: agents are refused. A start with a `recipe` that has a machine
		 * profile writes it to the machine's working slot first, which is what a started shot runs.
		 */
		shot: method(obj({ action: oneOf("start", "stop"), recipe: opt(str()) })),
		/** Sets a recipe's machine profile on the Lita's own button. A person's alone. */
		sendProfile: method(obj({ recipe: str() })),
		/** Keeps Lita Bridge connected, to the Lita and the scale, for the next half minute: a Brew screen calls it while open. */
		hold: method(obj({})),
		/** Zeroes the scale. */
		tare: method(obj({})),
		/** A new bean from a roaster's link or words, filled in by the barista in the background. A person's alone. */
		addFrom: method(obj({ text: str({ min: 1, max: 5_000 }) }), obj({ id: str() })),
	},
});

export const PHOTO_PATH = coffeePlugin.route("photo");
/** A photo up to this size is taken; the page makes them smaller first. */
export const MAX_PHOTO = 20 * 1024 * 1024;

/** The agents' tools, one switch each. */
export const SWITCHES = ["read", "save_bean", "save_recipe", "log_brew"] as const;
export const CoffeeToolsKind = coffeePlugin.thing("tools", toolSwitches(SWITCHES, "Coffee"));
export const Switch = switchSchemas(SWITCHES).Tool;
