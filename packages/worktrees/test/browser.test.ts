// A worktree as a person meets it: switched on at a project's start screen, the agent's work in it put on main with a
// press, and cleared away. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; WORKTREES_SHOTS=<folder> keeps
// screenshots.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context, type SessionId, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things, WorkerRunners } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { Keeper } from "../keeper.ts";
import { faults } from "./faults.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** Other plugins to try it with, by folder: `WORKTREES_BESIDE=studio,selection`. */
const BESIDE = (process.env.WORKTREES_BESIDE?.split(",") ?? []).map((name) =>
	fileURLToPath(new URL(`../../${name}/`, import.meta.url)),
);
const START = "[data-coding-start-composer]";
const SESSION = "[data-coding-session]";
const SWITCH = "[data-tung-worktree-start]";
const CHIP = "[data-tung-worktree]";
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
/** The button after the model's name, their words on one line; the words' middles, and where each starts. On a phone a
 * session's button is its sign alone. */
const ROW = `(() => {
	const words = (within) => {
		const walk = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
		while (walk.nextNode()) {
			const range = document.createRange();
			range.selectNodeContents(walk.currentNode);
			const { left, top, bottom, height } = range.getBoundingClientRect();
			if (height > 0 && walk.currentNode.textContent.trim() !== "") return { left, middle: (top + bottom) / 2 };
		}
	};
	const button = [...document.querySelectorAll("[data-tung-worktree-start], [data-tung-worktree]")].find((each) => each.getBoundingClientRect().height > 0);
	const model = button.closest("[data-composer-footer]").querySelector("[data-providers-picker]");
	const sign = button.querySelector("svg").getBoundingClientRect();
	return { button: words(button) ?? { left: sign.left, middle: (sign.top + sign.bottom) / 2 }, model: words(model) };
})()`;
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;

it("gives a new session a worktree, lands its work, and clears it away", { skip: BROWSER_SKIP }, async () => {
	const top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-page-")));
	const shop = join(top, "shop");
	const git = async (cwd: string, ...args: string[]) =>
		(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
	await mkdir(join(shop, "node_modules/left"), { recursive: true });
	await git(shop, "init", "-q", "-b", "main");
	await git(shop, "config", "user.name", "Ann");
	await git(shop, "config", "user.email", "ann@example.com");
	await writeFile(join(shop, "node_modules/left/index.js"), "one");
	await writeFile(join(shop, ".gitignore"), "node_modules/\n");
	await writeFile(join(shop, "cart.ts"), "1\n");
	await git(shop, "add", ".");
	await git(shop, "commit", "-qm", "The shop");
	await git(top, "clone", "-q", "--bare", shop, "shared.git");
	await git(shop, "remote", "add", "origin", join(top, "shared.git"));
	await git(shop, "fetch", "-q");

	const page = await openPage(
		{ plugins: [ROOT, ...BESIDE, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP, colorScheme: "dark" },
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.WORKTREES_SHOTS === undefined) return;
		await new Promise((resolve) => setTimeout(resolve, 900));
		await browser.screenshot(join(process.env.WORKTREES_SHOTS, `${name}.png`));
	};
	const until = async (what: string, holds: () => Promise<boolean> | boolean) => {
		for (let tries = 0; tries < 150; tries++) {
			if (await holds()) return;
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		assert.fail(`waited too long: ${what}`);
	};
	const lined = async (where: string) => {
		type Words = { readonly left: number; readonly middle: number };
		const { button, model } = await browser.evaluate<{ button: Words; model: Words }>(ROW);
		// A sign alone stands by the computer's, which Pi has a pixel under the words' middle.
		assert.ok(
			Math.abs(button.middle - model.middle) < (where === "a session on a phone" ? 1.25 : 0.75),
			`${where}: ${button.middle} beside ${model.middle}`,
		);
		// Studio's order; Pi has a plugin's button first.
		if (process.env.WORKTREES_BESIDE?.includes("studio") === true)
			assert.ok(model.left < button.left, `${where}: the model starts the row`);
	};
	const send = async (at: string, words: string) => {
		await browser.type(`${at} [data-message]`, words);
		await browser.click(`${at} [data-composer-send]`);
	};
	const work = (file: string) =>
		callAnswer("bash", { command: `pwd > where.txt; cat node_modules/left/index.js; echo ${file} > ${file}` });
	try {
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const provider = await testModelProvider(
			server,
			{
				workspace: pi,
				by: page.as,
				script: [
					work("pay.ts"),
					"Apple Pay works.",
					callAnswer("bash", { command: "rm where.txt; git add -A; git commit -qm 'Add Apple Pay'" }),
					"Committed.",
				],
			},
			context,
		);
		const project = await server.host.root(async (ctx) => {
			const { workspace } = await makeWorkspace(
				await ctx.get(Things, {}),
				Project,
				{
					workspace: pi,
					name: "Shop",
					input: { folder: shop, model: { provider, model: ids.model("faux-1"), thinking: "off" } },
					by: { kind: "person", person: page.as.person },
				},
				ctx,
			);
			return workspace;
		}, context);

		// From Coding's own start, as a person gets there: the project's row, then its start screen.
		await page.open(`/?app=${CodingApp}`);
		const row = `[data-coding-row="${project}"]`;
		await browser.wait(there(row));
		await browser.click(`${row} [data-coding-row-name]`);
		await browser.wait(there(`${START} ${SWITCH}`));
		assert.equal(await browser.evaluate(there(`${SWITCH}[data-tung-worktree-start="off"]`)), true);
		await browser.click(SWITCH);
		await browser.wait(there(`${SWITCH}[data-tung-worktree-start="on"][aria-pressed="true"]`));
		const home = join(top, ".worktrees/shop");
		await until("the spare", () => existsSync(join(home, ".spare/node_modules/left/index.js")));
		await lined("a start");
		await shot("start-desktop");

		await send(START, "Add Apple Pay");
		await browser.wait(says("Apple Pay works."));
		await browser.wait(`document.querySelector(${JSON.stringify(CHIP)})?.dataset.tungWorktree !== ""`);
		const name = await browser.evaluate<string>(`document.querySelector("${CHIP}").dataset.tungWorktree`);
		const tree = join(home, name);
		// The agent's first step was in the worktree already, with the dependencies, and the project's folder is as it was.
		assert.equal((await readFile(join(tree, "where.txt"), "utf8")).trim(), tree);
		assert.equal(await git(shop, "status", "--porcelain"), "");
		await until("the next spare", () => existsSync(join(home, ".spare")));

		await browser.click(CHIP);
		await browser.wait(says("2 files not committed."));
		await shot("dirty-desktop");
		await browser.click("[data-tung-worktree-commit]");
		await browser.wait(says("Committed."));
		await until("the commit", async () => (await git(tree, "status", "--porcelain")) === "");
		await browser.wait(`!${there("[data-tung-worktree-sheet]")}`);
		await browser.click(CHIP);
		await browser.wait(there("[data-tung-worktree-land]"));
		await shot("ready-desktop");
		await browser.click("[data-tung-worktree-land]");
		await browser.wait(says("1 commit on main, pushed."));
		await shot("landed-desktop");
		assert.equal(await git(shop, "show", "origin/main:pay.ts"), "pay.ts");
		assert.equal(await readFile(join(shop, "pay.ts"), "utf8"), "pay.ts\n");

		await browser.size(PHONE);
		await browser.reload();
		await browser.wait(there(CHIP));
		await lined("a session on a phone");
		await shot("session-phone");
		await browser.click(CHIP);
		await browser.wait(says("No changes beyond main."));
		await shot("sheet-phone");

		const session = await browser.evaluate<SessionId>(`document.querySelector("${SESSION}").dataset.codingSession`);
		await browser.click("[data-tung-worktree-leave]");
		await browser.wait(there('[data-tung-worktree-sheet="leave"]'));
		await shot("leave-phone");
		await browser.click('[data-tung-worktree-sheet="leave"] [data-things-confirm-go]');
		await browser.wait(`document.querySelector(${JSON.stringify(CHIP)})?.dataset.tungWorktree === ""`);
		await until(
			"the copy and its branch gone",
			async () => !existsSync(tree) && (await git(shop, "branch", "--list", `pi/${name}`)) === "",
		);

		// And into one again, from the session.
		await browser.wait(`!${there("[data-tung-worktree-sheet]")}`);
		await browser.click(CHIP);
		await browser.wait(there("[data-tung-worktree-begin]"));
		await shot("move-phone");
		await browser.click("[data-tung-worktree-begin]");
		await browser.wait(`document.querySelector(${JSON.stringify(CHIP)})?.dataset.tungWorktree !== ""`);
		assert.equal((await readdir(home)).filter((entry) => !entry.startsWith(".")).length, 1);
		await page.open(`/at/w/${project}?app=${CodingApp}`);
		await browser.wait(there(`${SWITCH}[data-tung-worktree-start="on"]`));
		await lined("a start on a phone");
		await shot("start-phone");

		// Archived, its worktree goes with nothing left in it; restored, it is back before the agent's next step.
		const again = (await readdir(home)).find((entry) => !entry.startsWith(".")) as string;
		const archive = (archived: boolean) =>
			server.host.root(async (ctx) => {
				const move = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
				await move?.archiveWorkspace({ workspace: session, archived }, ctx);
			}, context);
		await archive(true);
		await server.host.root(async (ctx) => (await ctx.get(Keeper, {})).tidy({}, ctx), context);
		assert.equal(existsSync(join(home, again)), false);
		await (await server.host.registry(WorkerRunners, context)).value?.stop(session);
		await archive(false);
		await page.open(`/at/w/${session}?app=${CodingApp}`);
		await browser.wait(there(`${SESSION} [data-message]`));
		await until("the worktree back", () => existsSync(join(home, again, "node_modules/left/index.js")));
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(faults(server.errors), []);
	} finally {
		await page.close(context);
		await rm(top, { recursive: true, force: true });
	}
});
