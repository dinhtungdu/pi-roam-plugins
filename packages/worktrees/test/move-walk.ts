// The agent moves its session into a copy in the middle of its run, as the person sees it: the button and the sheet have the
// copy while the agent still works, and what it pushed is on main. On a page of the size asked for.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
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
import { TOOLS } from "../told.ts";
import { faults } from "./faults.ts";
import { BESIDE, CHIP, there } from "./pull-page.ts";
import { comes } from "./shop.ts";

const START = "[data-coding-start-composer]";
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const script = (code: string) => callAnswer("codemode", { code });
const plugin = (folder: string) => fileURLToPath(new URL(`../../${folder}/`, import.meta.url));

export const walkMove = (size: "desktop" | "phone") =>
	it(`shows the copy its agent moved into while it works, on a ${size}`, { skip: BROWSER_SKIP }, async () => {
		const top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-move-")));
		const shop = join(top, "shop");
		const git = async (cwd: string, ...args: string[]) =>
			(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
		await git(top, "init", "-q", "-b", "main", shop);
		await git(shop, "config", "user.name", "Ann");
		await git(shop, "config", "user.email", "ann@example.com");
		await writeFile(join(shop, "cart.ts"), "1\n");
		await git(shop, "add", ".");
		await git(shop, "commit", "-qm", "The shop");
		await git(top, "clone", "-q", "--bare", shop, "shared.git");
		await git(shop, "remote", "add", "origin", join(top, "shared.git"));
		await git(shop, "fetch", "-q");
		const viewport = size === "desktop" ? DESKTOP : PHONE;
		const page = await openPage(
			{
				plugins: [plugin("worktrees"), ...BESIDE.map(plugin), TEST_MODEL_PROVIDER],
				as: owner,
				viewport,
				colorScheme: "dark",
			},
			context,
		);
		const { browser, server } = page;
		const shot = async (name: string) => {
			if (process.env.WORKTREES_SHOTS === undefined) return;
			await new Promise((resolve) => setTimeout(resolve, 900));
			await browser.screenshot(join(process.env.WORKTREES_SHOTS, `${name}-${size}.png`));
		};
		try {
			const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
			const provider = await testModelProvider(
				server,
				{
					workspace: pi,
					by: page.as,
					script: [
						callAnswer("bash", { command: "echo pay > pay.ts" }),
						script(`return await tools.${TOOLS.begin}({ take: ["pay.ts"] });`),
						callAnswer("bash", { command: `pwd > ${top}/where; while [ ! -f ${top}/go ]; do sleep 0.1; done` }),
						callAnswer("bash", { command: "git add -A && git commit -qm 'Add Apple Pay'" }),
						script(`return await tools.${TOOLS.land}();`),
						"Apple Pay is on main.",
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
			await page.open(`/at/w/${project}?app=${CodingApp}`);
			await browser.wait(there(`${START} [data-message]`));
			await browser.type(`${START} [data-message]`, "Add Apple Pay");
			await browser.click(`${START} [data-composer-send]`);
			await comes("the agent at work in its copy", () => existsSync(join(top, "where")));
			// While it works: the copy's name, and nothing left of its file in the project's folder.
			await browser.wait(`(document.querySelector(${JSON.stringify(CHIP)})?.dataset.tungWorktree ?? "") !== ""`);
			const name = await browser.evaluate<string>(
				`document.querySelector(${JSON.stringify(CHIP)}).dataset.tungWorktree`,
			);
			const copy = join(top, ".worktrees/shop", name);
			assert.equal((await readFile(join(top, "where"), "utf8")).trim(), copy);
			assert.equal(await git(shop, "status", "--porcelain"), "");
			await browser.click(CHIP);
			await browser.wait(says("1 file not committed."));
			await shot("moved");
			await writeFile(join(top, "go"), "");
			await browser.wait(says("Apple Pay is on main."));
			assert.equal(await git(shop, "show", "origin/main:pay.ts"), "pay");
			assert.equal(await readFile(join(shop, "pay.ts"), "utf8"), "pay\n");
			await page.open(`/at/w/${project}?app=${CodingApp}`);
			await browser.wait(there(`${START} [data-message]`));
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);
		} finally {
			await page.close(context);
			await rm(top, { recursive: true, force: true });
		}
	});
