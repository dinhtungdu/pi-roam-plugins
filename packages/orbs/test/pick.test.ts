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

it("starts a session in an orb picked as Amp Orb's scratch folder", { skip: BROWSER_SKIP }, async () => {
	const top = realpathSync(mkdtempSync(join(tmpdir(), "orbs-pick-")));
	const [home, shop] = [join(top, "home"), join(top, "shop")];
	Object.assign(process.env, {
		ORBS_FAKE: top,
		TUNG_ORBS_HOME: home,
		TUNG_ORBS_AMP: fileURLToPath(new URL("amp.mjs", import.meta.url)),
	});
	const setUp = `git init -q -b main shop && cd shop && echo 1 > cart.ts && git add . &&
		git -c user.name=Ann -c user.email=ann@example.com commit -qm "The shop" &&
		git clone -q --bare . ../shared.git && git remote add origin "${top}/shared.git"`;
	execFileSync("sh", ["-c", setUp], { cwd: top });
	const plugins = [...["orbs", "worktrees", "studio"].map(plugin), TEST_MODEL_PROVIDER];
	const page = await openPage({ plugins, as: owner, viewport: DESKTOP }, context);
	const { browser, server } = page;
	try {
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const script = [callAnswer("bash", { command: "echo pay > pay.ts" }), "Apple Pay is in."];
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
		const project = await server.host.root(async (ctx) => {
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const by = { kind: "person", person: page.as.person } as const;
			const what = { workspace: pi, name: "Shop", input: { folder: shop, model }, by };
			return (await makeWorkspace(await ctx.get(Things, {}), Project, what, ctx)).workspace;
		}, context);
		await page.open(`/at/w/${project}?app=${CodingApp}`);
		await browser.wait(there("[data-tung-worktree-start]"));
		await browser.evaluate(
			`[...document.querySelectorAll("button")].filter((each) => each.textContent.includes("Change folder")).at(-1).click()`,
		);
		await browser.wait(there(ROW));
		await browser.click(ROW);
		await browser.wait(there('[data-command-row="Scratch folder"]'));
		await browser.click('[data-command-row="Scratch folder"]');
		await browser.wait(
			`!${there("[data-command-menu]")} && ${there("[data-coding-start-places] [data-sessions-location]")}`,
		);
		await browser.wait(`!${there("[data-tung-worktree-start]")}`);
		await browser.wait(there("[data-tung-just-orb]"));
		if (process.env.ORBS_SHOTS) await browser.screenshot(join(process.env.ORBS_SHOTS, "picked.png"));
		await browser.click("[data-tung-orb-next]");
		await browser.wait(there('[data-tung-orb-sizes] [data-tung-orb-size="a1.medium"]'));
		if (process.env.ORBS_SHOTS) await browser.screenshot(join(process.env.ORBS_SHOTS, "sizes.png"));
		await browser.click('[data-tung-orb-sizes] [data-tung-orb-size="a1.medium"]');
		await browser.wait(`${there('[data-tung-orb-next="a1.medium"]')} && !${there("[data-tung-orb-sizes]")}`);
		if (process.env.ORBS_SHOTS) await browser.screenshot(join(process.env.ORBS_SHOTS, "sized.png"));
		await browser.type("[data-coding-start-composer] [data-message]", "Add Apple Pay");
		await browser.click("[data-coding-start-composer] [data-composer-send]");
		await browser.wait(there('[data-tung-orb="starting"]'));
		await browser.wait(`document.body.textContent.includes("Apple Pay is in.")`);
		assert.equal(existsSync(join(home, "workspace/repo/pay.ts")), true);
		assert.equal(existsSync(join(shop, "pay.ts")), false);
		assert.match(readFileSync(join(top, "calls"), "utf8"), /^start a1\.medium$/m);
	} finally {
		writeFileSync(join(top, "stop"), "");
		await page.close(context);
	}
});
