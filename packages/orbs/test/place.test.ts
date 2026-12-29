// As a person does it: one press on Amp Orb, a message, and the work is in the orb, not on this Mac.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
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
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const plugin = (folder: string) => fileURLToPath(new URL(`../../${folder}/`, import.meta.url));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const ROW = '[data-command-row="Amp Orb"]';
const DEVICE = '[data-command-row="This device"]';

it("takes the project's folder after one press on This device, and shows the switch only off the orb", { skip: BROWSER_SKIP }, async () => {
	const top = realpathSync(mkdtempSync(join(tmpdir(), "orbs-place-")));
	const [home, shop] = [join(top, "home"), join(top, "shop")];
	Object.assign(process.env, {
		ORBS_FAKE: top,
		TUNG_ORBS_HOME: home,
		TUNG_ORBS_AMP: fileURLToPath(new URL("amp.mjs", import.meta.url)),
	});
	const setUp = `git init -q -b main shop && cd shop && echo 1 > cart.ts && git add . &&
		git -c user.name=Ann -c user.email=ann@example.com commit -qm "The shop"`;
	execFileSync("sh", ["-c", setUp], { cwd: top });
	const plugins = [...["orbs", "worktrees", "studio"].map(plugin), TEST_MODEL_PROVIDER];
	const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, context);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.ORBS_SHOTS) await browser.screenshot(join(process.env.ORBS_SHOTS, `${name}.png`));
	};
	const changeFolder = () =>
		browser.evaluate(
			`[...document.querySelectorAll("button")].filter((each) => each.textContent.includes("Change folder") || each.matches("[data-coding-start-places] [data-sessions-location]")).at(-1).click()`,
		);
	try {
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script: ["ok"] }, context);
		const project = await server.host.root(async (ctx) => {
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const by = { kind: "person", person: page.as.person } as const;
			const what = { workspace: pi, name: "Shop", input: { folder: shop, model }, by };
			return (await makeWorkspace(await ctx.get(Things, {}), Project, what, ctx)).workspace;
		}, context);
		await page.open(`/at/w/${project}?app=${CodingApp}`);
		await browser.wait(there("[data-tung-worktree-start]"));
		await changeFolder();
		await browser.wait(there(ROW));
		await browser.click(ROW);
		await browser.wait(`!${there("[data-command-menu]")} && ${there("[data-tung-just-orb]")}`);
		await browser.wait(`!${there("[data-tung-worktree-start]")}`);
		await shot("orb");
		await changeFolder();
		await browser.wait(there(DEVICE));
		await browser.click(DEVICE);
		await browser.wait(`!${there("[data-command-menu]")}`);
		await browser.wait(`!${there("[data-tung-just-orb]")} && ${there("[data-tung-worktree-start]")}`);
		// The project's own folder is its default: the sentence says no folder of its own.
		await shot("device");
		assert.equal(await browser.evaluate(there("[data-coding-start-places] [data-sessions-location]")), false);
	} finally {
		writeFileSync(join(top, "stop"), "");
		await page.close(context);
	}
});
