// A session in an orb as a person starts one: the switch by the message box, a message, and the agent's commands run there.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	sessionOf,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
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
import { Keeper } from "../keeper.ts";

const plugin = (folder: string) => fileURLToPath(new URL(`../../${folder}/`, import.meta.url));
const START = "[data-coding-start-composer]";
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

export const walk = (
	size: "desktop" | "phone",
	{ beside = [], broken = false }: { beside?: string[]; broken?: boolean } = {},
) =>
	it(
		`${broken ? "says why a session has no orb" : "starts a session in an orb"}${beside.length > 0 ? `, with ${beside}` : ""}, on a ${size}`,
		{ skip: BROWSER_SKIP },
		async () => {
			const top = await realpath(await mkdtemp(join(tmpdir(), "orbs-page-")));
			process.env.ORBS_FAKE = top;
			process.env.TUNG_ORBS_AMP = fileURLToPath(new URL("amp.mjs", import.meta.url));
			process.env.TUNG_ORBS_HOME = join(top, "home");
			if (broken) await writeFile(join(top, "broken"), "");
			const shop = join(top, "shop");
			const git = async (cwd: string, ...args: string[]) =>
				(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
			await git(top, "init", "-q", "-b", "main", shop);
			await git(shop, "config", "user.name", "Ann");
			await git(shop, "config", "user.email", "ann@example.com");
			await writeFile(join(shop, "cart.ts"), "1\n");
			await writeFile(join(shop, "AGENTS.md"), "Always count the teapots.\n");
			await git(shop, "add", ".");
			await git(shop, "commit", "-qm", "The shop");
			await git(top, "clone", "-q", "--bare", shop, "shared.git");
			await git(shop, "remote", "add", "origin", join(top, "shared.git"));
			const page = await openPage(
				{
					plugins: [
						plugin("orbs"),
						...beside.map(plugin),
						fileURLToPath(new URL("../../../test/spy/", import.meta.url)),
						TEST_MODEL_PROVIDER,
					],
					as: owner,
					viewport: size === "desktop" ? DESKTOP : PHONE,
					colorScheme: "dark",
				},
				context,
			);
			const { browser, server } = page;
			const shot = async (name: string) => {
				if (process.env.ORBS_SHOTS === undefined) return;
				await new Promise((resolve) => setTimeout(resolve, 700));
				await browser.screenshot(
					join(process.env.ORBS_SHOTS, `${name}-${size}${beside.length > 0 ? "-beside" : ""}.png`),
				);
			};
			try {
				const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
				const script = [callAnswer("bash", { command: "pwd; cat cart.ts; echo pay > pay.ts" }), "Apple Pay is in."];
				const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
				const project = await server.host.root(async (ctx) => {
					const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
					const by = { kind: "person", person: page.as.person } as const;
					const what = { workspace: pi, name: "Shop", input: { folder: shop, model }, by };
					return (await makeWorkspace(await ctx.get(Things, {}), Project, what, ctx)).workspace;
				}, context);
				await page.open(`/at/w/${project}?app=${CodingApp}`);
				await browser.wait(there('[data-tung-orb-start="off"]'));
				if (beside.includes("worktrees")) {
					await browser.wait(there('[data-tung-worktree-start="off"]'));
					await browser.click("[data-tung-worktree-start]");
					await browser.wait(there('[data-tung-worktree-start="on"]'));
				}
				await browser.click("[data-tung-orb-start]");
				await browser.wait(there('[data-tung-orb-start="on"]'));
				await browser.type(`${START} [data-message]`, "Add Apple Pay");
				await shot("start");
				await browser.click(`${START} [data-composer-send]`);
				if (broken) {
					await browser.wait(there('[data-tung-orb="failed"]'));
					await browser.wait(says("Apple Pay is in."));
					await browser.click("[data-tung-orb]");
					await browser.wait(says("Out of credits"));
					await shot("failed");
					await browser.click("[data-tung-orb-leave]");
					await browser.wait(there('[data-tung-orb="left"]'));
					return;
				}
				// The page is a session's at once, its message sent, while Amp starts the orb.
				await browser.wait(there('[data-tung-orb="starting"]'));
				await browser.wait(`!${says("Sending…")} && ${there("[data-tung-orb]")}`);
				await shot("starting");
				await browser.wait(says("Apple Pay is in."));
				await browser.wait(there('[data-tung-orb="ready"]'));
				await shot("working");
				const home = join(top, "home");
				const { stdout } = await promisify(execFile)("find", [home, "-name", "pay.ts"]);
				assert.equal(stdout.trim(), join(home, "shared/pay.ts"));
				assert.equal(existsSync(join(shop, "pay.ts")), false);
				const [first] = (await readFile(join(top, "asked"), "utf8")).split("\n");
				assert.match(first ?? "", /count the teapots/, "the project's rules are in the first request");
				await browser.click("[data-tung-orb]");
				await browser.wait(there("[data-tung-orb-sheet]"));
				await shot("sheet");
				assert.equal(
					(await readFile(join(top, "calls"), "utf8")).split("\n").filter((one) => one === "start").length,
					1,
				);
				// Archived with its session, and taken out again with it.
				const session = sessionOf(
					(await browser.evaluate<string>("location.pathname")).split("/").at(-1) as WorkspaceId,
				);
				const archived = () => readFile(join(top, "archived"), "utf8");
				const keeper = <T>(does: (held: Reference<typeof Keeper>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
					server.host.root(async (ctx) => does(await ctx.get(Keeper, {}), ctx), context);
				const put = (away: boolean) =>
					server.host.root(async (ctx) => {
						const place = withTicks(await ctx.get(Workspace, { workspace: project }), "move");
						await place?.archiveWorkspace({ workspace: session, archived: away }, ctx);
					}, context);
				await put(true);
				await keeper((held, ctx) => held.tidy({}, ctx));
				assert.equal(await archived(), "yes");
				await keeper((held, ctx) => held.starting({ session }, ctx));
				assert.equal(await archived(), "yes", "reading an archived session doesn't wake its orb");
				await put(false);
				await keeper((held, ctx) => held.starting({ session }, ctx));
				assert.equal(await archived(), "no");
				// The next session is on this Mac again.
				await page.open(`/at/w/${project}?app=${CodingApp}`);
				await browser.wait(there('[data-tung-orb-start="off"]'));
			} finally {
				await writeFile(join(top, "stop"), "");
				await page.close(context);
			}
		},
	);
