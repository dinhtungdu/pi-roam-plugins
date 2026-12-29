// Three coordinators with work of different kinds, for the page's tests and pictures: a café to open (a thread asks, one
// failed, one is at work, one is done and one is resolved), a trip to plan, and a shop's code.

import { type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import {
	coordinating,
	coordinatorAnswering,
	makePlace,
	modelAnswering,
	newSession,
	notesOf,
	questionsFor,
	saidIn,
	say,
	script,
	sessionsIn,
	type Tea,
	TOOLS,
	type World,
} from "./world.ts";

const make = (kind: "markdown_documents__document" | "html_widgets__widget", args: object) =>
	`await tools.pi__${kind}__make(${JSON.stringify(args)});`;
const start = (title: string, brief: string, model: object) =>
	`${TOOLS}start(${JSON.stringify({ title, brief, model })})`;

const PRICES = `# Supplier prices

| | Milk, 1 l | Beans, 1 kg | From |
| --- | --- | --- | --- |
| Dalat Farm | 1.10 € | 19 € | 20 l |
| Hof Berger | 1.25 € | – | 10 l |
| Nordröster | – | 24 € | 5 kg |
| Metro | 0.95 € | 16 € | none |

Dalat Farm is the cheapest that has both, and it delivers on Mondays and Thursdays.`;

/** A model whose answers can't be read: what it is asked fails. */
const BROKEN = ["\u0001call nothing"];

/** Where the pictures its threads show are. */
const BOARDS = import.meta.dirname;

export type Cafe = Tea & Readonly<Record<"menu" | "prices" | "reader" | "permits" | "sign", SessionId>>;

/** The café, all of its threads as said above. */
export async function cafe(world: World): Promise<Cafe> {
	const prices = await modelAnswering(world, [
		script(
			`${make("markdown_documents__document", { name: "Supplier prices", markdown: PRICES })} ${make("html_widgets__widget", { name: "What a cup costs", html: "<p>A flat white costs 0.62 €.</p>" })}`,
		),
		`All four suppliers are compared: Dalat Farm is cheapest for milk and beans together.\n\nThe table is in the document **Supplier prices**. Metro costs less, but doesn't deliver. Hof Berger didn't say what beans cost.\n\nThe price board by day: \`${BOARDS}/board-day.png\`\n\nThe price board by night: \`${BOARDS}/board-night.png\``,
		"With oat milk it is 0.71 €. It is in the table now.",
	]);
	const menu = await modelAnswering(world, [
		script(
			"return await tools.pi__things__workspace__ask({ question: 'Should the menu have food too, or drinks only?', choices: ['Drinks and cakes (recommended)', 'Drinks only', 'A small lunch as well'], why: 'Cakes need no kitchen permit, lunch does.' });",
		),
		"I asked whether there is food on it.",
		"The menu is written: twelve drinks and four cakes, on one page.",
	]);
	const permits = await modelAnswering(world, [
		script(
			`await ${TOOLS}note({ steps: ["List what a café needs", "Read the city's rules", "Ask how long each takes", "Write the list"] }); await ${TOOLS}note({ done: 1 });`,
		),
		callAnswer("bash", { command: "sleep 240" }),
	]);
	const model = { ...(await modelAnswering(world, BROKEN)) };
	const at = await coordinatorAnswering(
		world,
		[
			script(
				`return await Promise.all([${start("Compare supplier prices", "Milk and beans from four suppliers", prices)}, ` +
					`${start("Write the spring menu", "One page, ask about food", menu)}, ` +
					`${start("Choose a card reader", "Fees and rent", model)}, ` +
					`${start("Find out which permits it needs", "What the city wants, and by when", permits)}]);`,
			),
			"Four threads are on it: the supplier prices, the menu, a card reader and the permits. The menu will ask you whether there is food on it.",
			"The card reader's thread failed before it began. Shall I try again?",
			"✓",
		],
		{ name: "186 Coffee", goal: "Open the café on 3 March: suppliers, menu, permits, prices." },
	);
	const sign = await newSession(world, at.place, "Pick a colour for the sign", {
		model: await modelAnswering(world, ["Dark green, as on the cups."]),
	});
	await say(world, sign, "Which colour?");
	await notesOf(world, world.owner, at, ([note]) => (note?.line ?? "") !== "", "the sign");
	await coordinating(world, world.owner, at, (ref, ctx) =>
		withTicks(ref, "mark")!.setResolved({ thread: sign, resolved: true }, ctx),
	);
	await say(
		world,
		at.session,
		"We open on 3 March. Compare what milk and beans cost, write a spring menu, find a card reader and what the city wants from us",
	);
	await questionsFor(world, world.owner);
	await saidIn(world, at.session, (text) => text.includes("Shall I try again?"), "both reports");
	const sessions = await sessionsIn(world, world.owner, at.place, (names) => names.length === 6, "the threads");
	return {
		...at,
		sign,
		prices: sessions.get("Compare supplier prices")!,
		menu: sessions.get("Write the spring menu")!,
		reader: sessions.get("Choose a card reader")!,
		permits: sessions.get("Find out which permits it needs")!,
	};
}

/** A trip, with two threads at work. */
export async function trip(world: World): Promise<Tea> {
	const slow = await modelAnswering(world, [callAnswer("bash", { command: "sleep 240" })]);
	const at = await coordinatorAnswering(
		world,
		[
			script(
				`return await Promise.all([${start("Trains from Berlin", "By day, with one change", slow)}, ${start("A flat near the river", "Two rooms", slow)}]);`,
			),
			"One thread looks for trains, one for a flat near the river.",
		],
		{ name: "Lisbon in May", goal: "Ten days with the children, by train if it can be done." },
	);
	await say(world, at.session, "Find trains and a flat");
	await sessionsIn(world, world.owner, at.place, (names) => names.length === 3, "the threads");
	await saidIn(world, at.session, (text) => text.includes("One thread looks"), "the answer");
	return at;
}

/** A shop's code, in its project. */
export async function shop(world: World, folder: string): Promise<Tea> {
	const done = await modelAnswering(world, ["The checkout takes Apple Pay now, and its tests pass."]);
	const model = await modelAnswering(world, [
		script(`return await ${start("Apple Pay at the checkout", "Add it", done)};`),
		"A thread adds it.",
		"✓",
	]);
	const project = await makePlace(world, world.pi, Project.name, "storefront", { folder, model });
	const at = await coordinatorAnswering(world, ["Hi."], { in: project, name: "Checkout" });
	await say(world, at.session, "Add Apple Pay");
	await saidIn(world, at.session, (text) => text.includes("its tests pass"), "the report");
	return at;
}
