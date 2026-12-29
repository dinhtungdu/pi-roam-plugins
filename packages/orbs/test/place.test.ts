// As a person does it: one press on Amp Orb, a message, and the work is in the orb, not on this Mac.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	ThingsList,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { OrbKind } from "../contract.ts";

const plugin = (folder: string) => fileURLToPath(new URL(`../../${folder}/`, import.meta.url));
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const ROW = '[data-command-row="Amp Orb"]';
const DEVICE = '[data-command-row="This device"]';
const SCRATCH = '[data-command-row="Scratch folder"]';
const shownRows = `[...document.querySelectorAll("[data-command-menu] [data-command-row]")].filter((each) => each.offsetParent !== null).map((each) => each.dataset.commandRow).join("|")`;

it(
	"speaks of an orb default as Amp Orb in Pi's own menu, and shows the switch only off the orb",
	{ skip: BROWSER_SKIP },
	async () => {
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
			// As Pi's own menu: a machine opens its folders, and the menu stays until one is pressed.
			await browser.click(ROW);
			await browser.wait(there(SCRATCH));
			assert.equal(await browser.evaluate(shownRows), `${shop}|Scratch folder|This device`);
			await shot("orb-menu");
			await browser.click(SCRATCH);
			await browser.wait(`!${there("[data-command-menu]")} && ${there("[data-tung-just-orb]")}`);
			await browser.wait(`!${there("[data-tung-worktree-start]")}`);
			await shot("orb");
			await changeFolder();
			await browser.wait(there(DEVICE));
			await browser.click(DEVICE);
			await browser.wait(there(`[data-command-row="${shop}"]`));
			await browser.click(`[data-command-row="${shop}"]`);
			await browser.wait(`!${there("[data-command-menu]")}`);
			await browser.wait(`!${there("[data-tung-just-orb]")} && ${there("[data-tung-worktree-start]")}`);
			// The project's own folder is its default: the sentence says no folder of its own.
			await shot("device");
			assert.equal(await browser.evaluate(there("[data-coding-start-places] [data-sessions-location]")), false);

			// The project's default made Amp Orb, as Tung's Bloody Roam: the menu speaks of the orb as the default, not of a
			// folder, and This device lists its folders in full though Pi draws them in the same rows.
			await server.host.root(async (ctx) => {
				const first = async (workspace: WorkspaceId, kind: KindName) => {
					const listed = await (await ctx.get(ThingsList, { workspace, kind, from: "" })).list.watch(ctx);
					// The place's own comes last, after those it inherits.
					const row = listed.value.rows.at(-1);
					await listed.stop();
					return row;
				};
				const orb = idOf(OrbKind, (await first(pi, OrbKind.name))!)!;
				const defaults = idOf(SessionDefaultsKind, (await first(project, SessionDefaultsKind.name))!)!;
				const held = await ctx.get(SessionDefaultsKind.contract, { workspace: project, thing: defaults });
				const set = held.setFields;
				assert.ok(set !== undefined);
				await set({ location: { kind: "scratch", machine: orb } }, ctx);
			}, context);
			await page.open(`/at/w/${project}?app=${CodingApp}`);
			await browser.wait(there("[data-tung-orb-next]"));
			assert.equal(await browser.evaluate(there("[data-tung-worktree-start]")), false);
			await changeFolder();
			await browser.wait(there("[data-command-menu] [data-tung-orb-heading]"));
			await shot("menu");
			assert.equal(await browser.evaluate(shownRows), "Scratch folder at Amp Orb|This device");
			await browser.click(DEVICE);
			await browser.wait(there(SCRATCH));
			assert.equal(
				await browser.evaluate(shownRows),
				"Scratch folder at Amp Orb|Scratch folder|Home|Browse…|Amp Orb",
			);
			await shot("device-orb-default");
		} finally {
			writeFileSync(join(top, "stop"), "");
			await page.close(context);
		}
	},
);
