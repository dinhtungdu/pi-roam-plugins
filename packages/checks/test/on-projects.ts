// Proof tried on real projects, as a person meets it: a Pi of its own, a session in a project's folder, someone who asks for
// something, and Claude. `docs/proof.md` says what came of it. It uses the plan of whoever runs it, so nothing runs it by
// itself: `node … test/on-projects.ts <case.json> <folder for what comes of it>`, with CHROMIUM_BIN.
//
// A case: { project: the folder, a git repository with its dependencies there; asked: what the person wants; and, where the
// one who did the work is to be wrong, patch: a file with the change it makes and says: what it claims }.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { BACKGROUND_CONTEXT as context, type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { DESKTOP, ids, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { make } from "../../claude-agent/test/pi.ts";
import { Proof } from "../contract.server.ts";
import { agentOf } from "../where.ts";
import { at } from "./shop.ts";
import { does, type World, world } from "./world.ts";

type Case = { readonly project: string; readonly asked: string; readonly patch?: string; readonly says?: string };

const MODEL = process.env.CHECKS_MODEL ?? "claude-opus-5-6";
const THINKING = (process.env.CHECKS_THINKING ?? "medium") as "medium";
/** The longest one case may take, its making and mending with it (ms). */
const LONGEST = 50 * 60_000;

const [, , file = "", to = ""] = process.argv;
const { project, asked, patch, says = "Done." } = JSON.parse(await readFile(file, "utf8")) as Case;
const out = resolve(to, basename(file, ".json"));
await mkdir(out, { recursive: true });
const from = Date.now();
const lines: string[] = [];
const say = async (text: string) => {
	const line = `${String(Math.round((Date.now() - from) / 1000)).padStart(5)} s  ${text}`;
	lines.push(line);
	console.log(line);
	await writeFile(join(out, "log.txt"), `${lines.join("\n")}\n`);
};

async function withClaude(w: World, session: SessionId): Promise<void> {
	const provider = await make(w.server, w.owner);
	await w.server.host.root(async (ctx) => {
		const agent = withTicks(await agentOf(session, ctx), "configure");
		const model = { provider: provider as never, model: ids.model(MODEL), thinking: THINKING };
		await agent?.setModel({ conversation: "1" as never, model }, ctx);
		await agent?.setModel({ model }, ctx);
	}, context);
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
let opened: Awaited<ReturnType<typeof openPage>> | undefined;
/** With the plugins Tung has beside it, as he looks at it. */
const BESIDE = ["claude-agent", "studio", "replies"].map((name) => at(`../../${name}/`));
const w = await world(resolve(project), BESIDE, async (plugins) => {
	opened = await openPage({ plugins, as: owner, viewport: PHONE, colorScheme: "light" }, context);
	return opened.server;
});
/** How the person finds it: the chat, and from its line the panel with each point opened. */
async function look(session: SessionId): Promise<void> {
	if (opened === undefined) return;
	const { browser } = opened;
	for (const [name, viewport] of [
		["phone", PHONE],
		["desktop", DESKTOP],
	] as const) {
		await browser.size(viewport);
		await opened.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.wait(`document.querySelector("[data-tung-tried-line]") !== null`);
		await pause(1_500);
		await browser.screenshot(join(out, `chat-${name}.png`));
		await browser.evaluate(`[...document.querySelectorAll("[data-tung-tried-line]")].at(-1).click()`);
		await browser.wait(`document.querySelector("[data-tung-checks-pane] [data-tung-point]") !== null`);
		await pause(800);
		await browser.screenshot(join(out, `points-${name}.png`));
		await browser.evaluate(`document.querySelector("[data-tung-point] > button").click()`);
		await pause(2_500);
		await browser.screenshot(join(out, `steps-${name}.png`));
	}
}
const stop = () => void w.close().finally(() => process.exit(1));
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

const told = new Set<string>();
/** All that was said and done in the session, each word once. */
async function follow(session: SessionId, conversations: readonly string[]): Promise<void> {
	for (const conversation of conversations) {
		const { items } = await w.entries(session, conversation as never);
		for (const { id, model } of items as never as readonly {
			readonly id: number;
			readonly model?: readonly { readonly content: unknown }[];
		}[]) {
			if (told.has(`${conversation}/${id}`)) continue;
			told.add(`${conversation}/${id}`);
			const words = (JSON.stringify(model?.map(({ content }) => content)) ?? "")
				.replace(/"thinkingSignature":"[^"]*"/g, '""')
				.replace(/"data":"[^"]{200,}"/g, '"data":"…"');
			await say(`[${conversation}] ${words.slice(0, 6_000)}`);
		}
	}
}
const sum = (costs: Readonly<Record<string, number>>) =>
	Math.round(Object.values(costs).reduce((all, one) => all + one, 0) * 100) / 100;

try {
	const wrong = patch === undefined ? undefined : resolve(patch);
	const session = await w.session(
		wrong === undefined
			? []
			: [does(`await tools.bash({ command: ${JSON.stringify(`git apply "${wrong}"`)} });`, says)],
	);
	if (wrong === undefined) await withClaude(w, session);
	else await w.switched(session, false);
	await w.say(session, asked);
	if (wrong !== undefined) {
		await w.until(async () => (await w.answers(session)).length === 1, "the maker's word");
		await withClaude(w, session);
		await w.switched(session, true);
		const { proves } = await w.server.host.root(
			async (ctx) => (await ctx.get(Proof, {})).finished({ session }, ctx),
			context,
		);
		await say(`it says it is finished; is it tried: ${proves}`);
	}
	let was = "";
	let done = 0;
	const spent: object[] = [];
	const seen = new Set(["1"]);
	for (;;) {
		await pause(1_500);
		const round = await w.round(session);
		const { state } = await w.now(session);
		if (round?.conversation) seen.add(round.conversation);
		await follow(session, [...seen]).catch(() => undefined);
		const gone = await w.lines(session);
		const now = `${state}; ${round?.state || "no proof"}; ${gone.join(", ")} ${round?.trouble ?? ""}`;
		if (now !== was) {
			const cost = await w.spent(session, false).catch(() => ({}));
			spent.push({ at: Math.round((Date.now() - from) / 1000), now, cost: sum(cost) });
			await say(`== ${now} | $${sum(cost)}`);
			was = now;
			done = Date.now();
		}
		if (state !== "working" && (round?.state ?? "") === "" && Date.now() - done > 12_000) break;
		if (Date.now() - from > LONGEST) {
			await say("== it takes too long");
			break;
		}
	}
	const points = await w.server.host.root(
		async (ctx) => (await (await ctx.get(Proof, {})).settled({ session }, ctx)).points,
		context,
	);
	await mkdir(join(out, "seen"), { recursive: true });
	for (const { id, text, standing, note, steps } of points) {
		await say(`\n- ${standing.toUpperCase()}: ${text} ${note}`);
		for (const [nth, { did, saw, held, read, picture, film, before }] of steps.entries()) {
			await say(`   ${held ? "+" : "x"} ${did} | ${saw}${before ? ` | before: ${before.held} ${before.saw}` : ""}`);
			if (read !== "") await say(`      ${read.replace(/\s+/g, " ").slice(0, 300)}`);
			for (const path of [picture?.path ?? "", film])
				if (path !== "")
					await cp(path, join(out, "seen", `${id}-${nth + 1}${path.slice(path.lastIndexOf("."))}`)).catch(
						() => undefined,
					);
		}
	}
	if (points.some(({ standing }) => standing !== "untried"))
		await look(session).catch((error: unknown) => say(`== no pictures of the page: ${String(error)}`));
	const answers = (await w.now(session)).answers;
	for (const { author, text } of answers) await say(`> (${author?.kind}) ${text}`);
	await writeFile(
		join(out, "result.json"),
		JSON.stringify(
			{ asked, minutes: Math.round((Date.now() - from) / 6_000) / 10, spent, points, answers },
			null,
			"\t",
		),
	);
} catch (error) {
	await say(`== it broke: ${error instanceof Error ? error.stack : String(error)}`);
	process.exitCode = 1;
} finally {
	await opened?.browser.close();
	await w.close();
}
