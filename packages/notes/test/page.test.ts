// A note put in a coordinator as a person does it, on a phone and a desktop beside our other plugins: found without accents, read,
// followed as its file changes, found again once it was renamed; and what the agent there is told. A vault of its own in the
// test's home. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; NOTES_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { mkdir, realpath, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const NOTE = `---
created: 2026-12-27T05:14:42Z
updated: 2026-12-27T05:14:42Z
---
[[✱ Money]] - #project
**Goal:** Open a small coffee shop in 2027.

## Open
- [ ] Look at two places in Đại Mỗ
- [x] Ask [[Bar Inventory|the bar list]]

## Decisions
- Espresso only at first, no food.
`;

describe("a note", { concurrency: 2 }, () => {
	for (const [name, viewport] of [
		["phone", PHONE],
		["desktop", DESKTOP],
	] as const)
		it(`goes into a coordinator's Context on a ${name}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
			const page = await openPage(
				{
					plugins: [
						at("../"),
						...["studio", "coordinator", "replies"].map((each) => at(`../../${each}/`)),
						TEST_MODEL_PROVIDER,
					],
					as: owner,
					viewport,
					colorScheme: name === "phone" ? "dark" : "light",
				},
				context,
			);
			const { browser: b } = page;
			const shot = async (what: string) => {
				if (process.env.NOTES_SHOTS === undefined) return;
				await pause(600);
				await b.screenshot(join(process.env.NOTES_SHOTS, `${name}-${what}.png`));
			};
			const shown = (selector: string) =>
				`[...document.querySelectorAll(${JSON.stringify(selector)})].some((each) => each.checkVisibility({ visibilityProperty: true, opacityProperty: true }))`;
			const press = async (selector: string) => {
				await b.wait(shown(selector));
				await pause(400);
				await b.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
			};
			const narrow = async () =>
				assert.equal(await b.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
			try {
				const home = await realpath(page.server.home);
				const vault = join(home, "Mobile Documents/vault");
				await mkdir(join(vault, "Daily"), { recursive: true });
				await mkdir(join(home, "Library/Application Support/obsidian"), { recursive: true });
				await writeFile(
					join(home, "Library/Application Support/obsidian/obsidian.json"),
					JSON.stringify({ vaults: { a: { path: vault, ts: 1 } } }),
				);
				await writeFile(join(vault, "Water.md"), "Water");
				await writeFile(join(home, "Prices.md"), "Milk 1.10");
				await writeFile(join(vault, "Daily/12-26.md"), "# Saturday 2026");
				await pause(20);
				await writeFile(join(vault, "Mở quán cà phê.md"), NOTE);

				await page.open("/?app=tung.coordinator.app");
				await press("[data-page-act]");
				await b.wait(shown("[data-coordinator-make-name]"));
				await b.type("[data-coordinator-make-name]", "Coffee shop");
				// A note and a file can be given to it before it is there.
				const label = (words: string) =>
					`[...document.querySelectorAll("[data-files-picker] button")].find((each) => each.textContent.trim().startsWith(${JSON.stringify(words)}))`;
				await press("[data-coordinator-gather-add]");
				await shot("0-menu");
				await press('[data-coordinator-add-kind="tung.notes.note"]');
				await press('[data-notes-found="Water.md"]');
				await shot("0-note");
				await press("[data-coordinator-gather-go]:not([disabled], [data-disabled])");
				await b.wait(shown('[data-coordinator-gathered="tung.notes.note"]'));
				await press("[data-coordinator-gather-add]");
				await press('[data-coordinator-add-kind="file"]');
				await b.wait(`${label("Prices.md")} !== undefined`);
				await pause(500);
				await b.evaluate(`${label("Prices.md")}.click()`);
				await b.wait(shown('[data-coordinator-gathered="file"]'));
				assert.equal(
					await b.evaluate(`document.querySelector("[data-coordinator-make-name]").value`),
					"Coffee shop",
				);
				await narrow();
				await shot("0-form");
				await press("[data-coordinator-make-go]");
				await press('[data-coordinator-tab="context"]');
				await b.wait(shown('[data-coordinator-source="file"]'));
				await b.wait(shown('[data-coordinator-source="tung.notes.note"]'));
				await shot("0-given");
				await press("[data-coordinator-add]");
				await b.wait(shown('[data-coordinator-add-kind="tung.notes.note"]'));
				await shot("1-add");
				await press('[data-coordinator-add-kind="tung.notes.note"]');
				await b.wait(shown("[data-notes-found]"));
				assert.equal(
					await b.evaluate(
						`document.querySelector("[data-notes-found]").getAttribute("data-notes-found").normalize("NFC")`,
					),
					"Mở quán cà phê.md",
					"the last changed first",
				);
				await shot("2-find");
				await b.type("[data-notes-find] input, input[data-notes-find]", "mo quan");
				await b.wait(`document.querySelectorAll("[data-notes-found]").length === 1`);
				await press("[data-notes-found]");
				await narrow();
				await shot("3-chosen");
				const make = `[...document.querySelectorAll("button")].find((each) => each.textContent.trim() === "Make" && !each.disabled)`;
				await b.wait(`${make} !== undefined`);
				await b.evaluate(`${make}.click()`);
				// Made: its page opens by itself, or its row stands in Context.
				await b.wait(
					`${shown("[data-notes-text]")} || document.querySelectorAll('[data-coordinator-source="tung.notes.note"]').length === 2`,
				);
				await shot("4-made");
				if (await b.evaluate(shown("[data-notes-text]"))) await b.back();
				await press('[data-coordinator-source="tung.notes.note"]');
				await b.wait(shown("[data-notes-text]"));
				const text = await b.text("[data-notes-text]");
				assert.doesNotMatch(text, /created:|\[\[/);
				assert.match(text, /the bar list/);
				assert.equal(
					await b.evaluate(`document.querySelector("[data-notes-edit]").getAttribute("href").normalize("NFC")`),
					`obsidian://open?vault=vault&file=${encodeURIComponent("Mở quán cà phê.md")}`,
				);
				await narrow();
				await shot("5-note");

				await writeFile(join(vault, "Mở quán cà phê.md"), `${NOTE}- Rent under 15 million.\n`);
				await b.wait(`document.querySelector("[data-notes-text]").textContent.includes("Rent under")`);

				await rename(join(vault, "Mở quán cà phê.md"), join(vault, "Quán 186.md"));
				await b.wait(shown("[data-notes-gone]"));
				await shot("6-gone");
				await press("[data-notes-gone] button");
				await press('[data-notes-found="Quán 186.md"]');
				await b.wait(shown("[data-notes-text]"));
				assert.equal(await b.evaluate(shown("[data-notes-gone]")), false);
				assert.deepEqual(b.errors, []);
			} catch (error) {
				await shot("failed");
				throw error;
			} finally {
				await page.close(context);
			}
		});
});
