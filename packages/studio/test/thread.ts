// A conversation as long as a real one, for the calm chat's tests and pictures: what a person wrote, and between it
// messages of other sessions, plugins' news, a subagent's report, one that failed, drawn answers and a question.
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import type { ConversationKey, InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { DetailLevel } from "../detail.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** One message to the agent and what it answers, its calls first. `meanwhile`: these come while it is at work. */
export type Step = {
	readonly by: "you" | "Polish" | "Checks" | "reviewer" | "failed" | "Night watch" | "Kim";
	readonly text: string;
	readonly answers?: readonly string[];
	readonly meanwhile?: readonly Omit<Step, "answers" | "meanwhile">[];
};

export const REPORT = `The cart is on main, and I looked at every screen of it at 390, 420 and 1440 pixels, light and dark.

## What changed

- **Total:** it stood 6px off the line of the prices. It is on it now, also with four digits.
- **Remove:** a button of 44px behind each row, where it was an icon nobody could hit.
- **Empty cart:** one line and the way back to the shop.

\`\`\`ts
export const total = (rows: readonly Row[]) => rows.reduce((sum, { price, count }) => sum + price * count, 0);
\`\`\`

Not checked: a cart with more than forty rows, and Safari before 26. The pictures are in \`/tmp/cart/after\`. If the header changes again, the sticky total needs another look, as its place hangs on the header's height: tell me and I go on from here with the same copy.`;

/** The agent asks to be Admin: a card of Pi's that waits on the person. */
const ASK = "ask";

const DRAWN = `Six of nine are on main. Nothing waits on you.

\`\`\`openui-lang
root = Card([facts])
facts = Facts([Fact("On main", 6, "Two since this morning", "success"), Fact("At work", 2, "Search, receipts", "info"), Fact("Not begun", 1, "Google Pay")])
\`\`\``;

const bash = (command: string) => callAnswer("bash", { command });

export const BUSY = [
	{
		by: "Polish",
		text: "I begin with the search page now. The list there jumps as pictures come in; I hold their room.",
	},
	{ by: "Checks", text: "Checks finished: 214 passed, none failed, for the files as they are." },
	{ by: "reviewer", text: REPORT },
	{ by: "Kim", text: "Looks good to me." },
] as const satisfies Step["meanwhile"];

/** The whole conversation, in order. */
export const THREAD: readonly Step[] = [
	{
		by: "you",
		text: "The checkout should be ready by Friday. Cart, Apple Pay, receipts, and the search page is slow",
		answers: [
			bash("ls && git log --oneline | head -5; true"),
			callAnswer("read", { path: "package.json" }),
			"Four things to do, and they don't get in each other's way. I start the cart and the search page first; Apple Pay needs the cart, so it comes after.",
		],
	},
	{
		by: "Polish",
		text: REPORT,
		answers: [
			bash("git show --stat HEAD | head -20; true"),
			bash("git status --short; true"),
			"The cart was polished as well: rows are easier to hit on a phone.",
		],
	},
	{ by: "you", text: "nice. where are we?", answers: [DRAWN] },
	{
		by: "you",
		text: "Look at everything once more before I show it to Kim",
		answers: [bash("sleep 3"), "All four are in good shape. Search is the only one still being looked at."],
		meanwhile: BUSY,
	},
	{
		by: "Night watch",
		text: "Look after the threads. Say only what the person has to know.",
		answers: ["Two sessions finished over night. Both are on main."],
	},
	{
		by: "failed",
		text: "I could not open the staging shop: it answers 502 since 09:40.",
		answers: ["Staging is down since 09:40, so Apple Pay can't be tried there. I look again in an hour."],
	},
	{
		by: "you",
		text: "ok. can you look after the plugins yourself from now on?",
		answers: [ASK, "I asked for it. Until you say yes I leave them as they are."],
	},
	{
		by: "Kim",
		text: "Can we have the prices in euro too?",
		answers: ["Yes. It is one setting; I add it to the cart."],
	},
	{ by: "you", text: "and Apple Pay only with a card", answers: ["Told. It goes on now."] },
	{ by: "Polish", text: "Search is done and on main.", answers: ["Search is fast now, and on main."] },
];

/** Entries wider than a phone: long links and paths, code, tables, and what an answer draws. */
const FAR =
	"a/very/long/folder/that/goes/on/and/on/without/any/room/to/break/in/it/at/all/packages/studio/quiet-runs.module.css";
const drawn = (s: string) => `Here.\n\n\`\`\`openui-lang\n${s}\n\`\`\``;
export const WIDE: readonly Step[] = [
	{
		by: "you",
		text: `see https://example.com/${FAR} and \`${FAR}\` ${"x".repeat(120)}`,
		answers: [`See https://example.com/${FAR} and \`/Users/ann/${FAR}\` and ${"y".repeat(120)}`],
	},
	{
		by: "you",
		text: "code",
		answers: [
			"```ts\nexport const total = (rows: readonly Row[]) => rows.reduce((sum, { price, count }) => sum + price * count, 0) + somethingElseThatIsLong;\n```\n\n| A | B | C | D | E | F |\n| --- | --- | --- | --- | --- | --- |\n| somethinglong | anotherlong | thirdlongword | fourthlongword | fifthlongword | sixth |",
		],
	},
	{
		by: "you",
		text: "table",
		answers: [
			drawn(
				`root = Card([t, b])\nt = Table([Col("Automation name", ["Look after", "b"]), Col("When it runs", ["Every day at nine", "x"]), Col("Last result", ["All of it is fine", "y"]), Col("Something", ["All of it is fine", "y"]), Col("Actions here", ["All of it is fine", "y"])])\nb = BarChart(["Mon","Tue","Wed","Thu","Fri","Sat","Sun"], [Series("Search", [1,2,3,4,5,6,7])])`,
			),
		],
	},
	{
		by: "you",
		text: "ideas",
		answers: [
			drawn(
				`root = Card([i, c, t, ch, car, ask])\ni = Ideas([Idea("Automations", "Prompts that run once, daily, on chosen weekdays or every so often.", "info", "clock")])\nc = Choices(["Setup","Backup","Writers"], [Choice("SQLite","My pick",["None","Copy one file","One at a time"],"database"), Choice("Postgres","When you outgrow",["A server to run","A scheduled dump","Many"],"server")])\nt = TagBlock(["one long tag of words", "another long tag of words", "third"])\nch = ContextCardBlock([ContextCardItem("a", Tag("Worktrees: pull requests"), "Add on to the existing plugin, for projects that don't push straight to main."), ContextCardItem("b", Tag("tung.tour", null, "sm", "info"), "A large change explained as a few steps, in an order that makes sense.")])\ncar = Carousel([[TextContent("one one one")],[TextContent("two")],[TextContent("three")]])\nask = Ask(["Show the yearly price of all of it", "Delete exports after thirty days", "Keep them"])`,
			),
		],
	},
];

/** Opened in the conversation once all of `steps` were said and answered. */
export async function openThread({
	viewport,
	signal,
	steps = THREAD,
	script: later = [],
	beside = ["worktrees", "visuals"],
}: {
	readonly viewport: Viewport;
	readonly signal?: AbortSignal;
	readonly steps?: readonly Step[];
	/** What the agent answers after them. */
	readonly script?: readonly string[] | undefined;
	readonly beside?: readonly string[];
}) {
	const page = await openPage(
		{
			plugins: [at("../"), ...beside.map((name) => at(`../../${name}/`)), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	const { browser, server } = page;
	let closed: Promise<unknown> | undefined;
	const close = () => {
		closed ??= page.close(context);
		return closed;
	};
	// A test that ran out of time leaves nothing running.
	signal?.addEventListener("abort", () => void close());
	const by = { kind: "person", person: page.as.person } as const;
	const made = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const model = async (name: string, script: readonly string[]) => ({
			provider: await testModelProvider(server, { workspace: pi, by: page.as, name, script }, context),
			model: ids.model("faux-1"),
			thinking: "off" as const,
		});
		const input = { folder: "/tmp", model: await model("Others", ["Fine."]) };
		const { workspace: shop } = await makeWorkspace(things, Project, { workspace: pi, name: "Shop", input, by }, ctx);
		const session = async (name: string, own?: Awaited<ReturnType<typeof model>>) =>
			(
				await makeWorkspace(
					things,
					SessionWorkspace,
					{ workspace: shop, name, input: own === undefined ? {} : { model: own }, by },
					ctx,
				)
			).workspace;
		const code = `await tools.pi__things__workspace__ask_elevation({ workspace: ${JSON.stringify(pi)}, why: "To keep the plugins up to date." });`;
		const script = steps
			.flatMap(({ answers }) => answers ?? ["Good."])
			.concat(later)
			.map((answer) => (answer === ASK ? callAnswer("codemode", { code }) : answer));
		return {
			shop,
			polish: await session("Pi UI polish and session fixes"),
			chat: await session("The shop", await model("Thread", script)),
		};
	}, context);
	const chat = sessionOf(made.chat);
	const authors: Readonly<Record<Step["by"], InputAuthor>> = {
		you: { ...by, name: "You" },
		Kim: { kind: "person", person: ids.person("kim"), name: "Kim" },
		Polish: { kind: "agent", session: sessionOf(made.polish), name: "Pi UI polish and session fixes" },
		Checks: { kind: "plugin", plugin: "acme.checks" as never, name: "Checks" },
		"Night watch": { kind: "plugin", plugin: "acme.watch" as never, name: "Night watch" },
		reviewer: { kind: "subagent", conversation: "2" as ConversationKey, name: "reviewer", outcome: "answered" },
		failed: { kind: "subagent", conversation: "3" as ConversationKey, name: "tester", outcome: "failed" },
	};
	let count = 0;
	/** Says `step`; settles once the agent has it. */
	const say = (step: Omit<Step, "answers" | "meanwhile">, whenBusy: "steer" | "followUp" = "followUp") =>
		server.host.root(async (ctx) => {
			count += 1;
			await (await ctx.get(SessionControl, { session: chat })).send(
				{
					text: step.text,
					author: authors[step.by],
					requestId: `said-${count}`,
					whenBusy,
				},
				ctx,
			);
		}, context);
	const until = async (done: () => Promise<boolean>) => {
		while (!(await done()) && signal?.aborted !== true) await new Promise((next) => setTimeout(next, 40));
	};
	const state = () =>
		server.host.root(
			async (ctx) => (await (await ctx.get(SessionControl, { session: chat })).answer({}, ctx)).state,
			context,
		);
	/** Settles once the agent rests. */
	const answered = () => until(async () => (await state()) === "idle");
	for (const step of steps) {
		await say(step);
		if (step.meanwhile !== undefined) {
			await until(async () => (await state()) === "working");
			for (const one of step.meanwhile) await say(one, "steer");
		}
		await answered();
	}
	/** Sets how much a chat shows, as the person does in Pi. */
	const detail = async (value: 1 | 2 | 3 | 4) =>
		(await server.client(page.as, context)).root(async (ctx) => {
			await (await ctx.get(MyPreferences, { key: DetailLevel.name })).set(
				{ version: DetailLevel.version, value },
				ctx,
			);
		}, context);
	return {
		page,
		browser,
		...made,
		detail,
		say,
		answered,
		close,
		open: (where: string = made.chat, more = "") => page.open(`/at/w/${where}?app=${CodingApp}${more}`),
	};
}
