// Work that is proven by itself, as a person meets it: they ask for something, read "Done", see that somebody tries it, read
// how it went as one line and press it for the way there; then what failed and was mended; the switch in the project's
// Settings. For a desktop and a phone, a test file each. CHECKS_SHOTS=<folder> keeps pictures in light and dark,
// CHECKS_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, type SessionId } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, ids, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { FILES, project } from "../../drive/test/projects.ts";
import { sharp } from "../../tasks/test/film.ts";
import { type Round, RoundStore } from "../rounds.ts";
import { faults } from "./faults.ts";
import { at, pause, sessionIn } from "./shop.ts";
import { judges, proves, scriptOf, Voices, voices, writes } from "./world.ts";

const BESIDE = (process.env.CHECKS_BESIDE?.split(",") ?? []).filter((n) => n !== "").map((n) => at(`../../${n}/`));
const SHOTS = process.env.CHECKS_SHOTS;
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const START = "[data-coding-start-composer]";
const PANE = "[data-tung-checks-pane]";
const CHIP = "[data-subagents-bar]";
const line = (then: string) => `[data-tung-tried-line="${then}"]`;
const standing = (point: number, how: string) => there(`[data-tung-point="${point}"][data-standing="${how}"]`);

const PLAN = {
	surface: "web",
	folder: "",
	prepare: [],
	run: ["node server.js"],
	env: {},
	open: "/",
	shows: "Allotment",
};
const PAGE = FILES.web["page.html"];
const clearing = (works: boolean) => ({
	"page.html": PAGE.replace("<ul></ul>", '<ul></ul><button id="all">Clear all</button>').replace(
		"\nshow();\n</script>",
		`\ndocument.querySelector("#all").onclick = async () => {${works ? '\n\tfor (const { id } of await (await fetch("/api/beds")).json()) await fetch("/api/beds/" + id, { method: "DELETE" });\n\tshow();' : "\n\tlist.replaceChildren();"}\n};\nshow();\n</script>`,
	),
});
const POINTS = [
	"One press clears all the beds, and they are still gone after the page is loaded again",
	"The gardener next door hears of it by mail",
];
const WAY = [
	{ type: "North side", into: "Bed" },
	{ press: "Plant it" },
	{ wait: "Beans in North side" },
	{ press: "Clear all" },
	{ go: "reload" },
	{ look: "rows", at: "data/beds.db", query: "SELECT name, plant FROM beds" },
	{ wait: "Allotment" },
];
const BESIDES = "The beds are gone at once: nobody is asked first, and there is no way back.";
const tried = (works: boolean) => [
	{
		point: 1,
		steps: [
			{ n: 3, saw: "Beans in North side stands in the list", held: true },
			{ n: 5, saw: "The list is empty", held: true },
			{
				n: 6,
				saw: works ? "Still empty: “Nothing grows yet.”" : "Beans in North side is back",
				held: works,
			},
			{ n: 7, saw: works ? "No row is left" : "The row was never deleted", held: works },
		],
	},
	{ point: 2, unchecked: "No mail may be sent from here, so whether it arrives can't be seen." },
];

export function byItself(size: "desktop" | "phone"): void {
	const viewport = size === "phone" ? PHONE : DESKTOP;
	it(`proves finished work by itself, on a ${size}`, { skip: BROWSER_SKIP, timeout: 110_000 }, async (t) => {
		const folder = await project(FILES.web);
		const provider = await voices();
		const opened = await openPage(
			{ plugins: [at("../"), at("../../drive/"), ...BESIDE, provider], as: owner, viewport, colorScheme: "light" },
			context,
		);
		const { browser, server } = opened;
		let up = true;
		const close = async () => {
			if (!up) return;
			up = false;
			await browser.close();
			await server.close(context);
			await folder.gone();
			await rm(provider, { recursive: true, force: true });
		};
		t.signal.addEventListener("abort", () => void close());
		const shot = async (name: string) => {
			if (SHOTS === undefined) return;
			for (const scheme of ["dark", "light"] as const) {
				await browser.colorScheme(scheme);
				await pause(500);
				await browser.screenshot(join(SHOTS, `itself-${name}-${size}-${scheme}.png`));
			}
		};
		const wide = () => browser.evaluate<number>("document.documentElement.scrollWidth - innerWidth");
		try {
			const place = await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const by = { kind: "person", person: opened.as.person } as const;
				const script = scriptOf([
					writes(clearing(false), "There is a **Clear all** button under the list now. I tested it, it works."),
					judges(POINTS),
					proves(PLAN, WAY, tried(false)),
					writes(clearing(true), "Clearing only emptied the list on the page. Now the beds are deleted too."),
					proves(PLAN, WAY, tried(true), { words: BESIDES }),
				]);
				const { thing } = await makeThing(
					things,
					Voices,
					{ workspace: pi, name: "Voices", input: { script: [...(script ?? [])] }, by },
					ctx,
				);
				const model = { provider: thing as never, model: ids.model("faux-1"), thinking: "off" } as const;
				const made = { workspace: pi, name: "Allotment", input: { folder: folder.root as never, model }, by };
				return (await makeWorkspace(things, Project, made, ctx)).workspace;
			}, context);
			/** A session where nothing was said yet. */
			const idle = () => sessionIn(server, opened.as, folder.root, ["Hello."], "Idle", Voices);
			await browser.size(DESKTOP);
			await opened.open(`/?app=${CodingApp}`);
			const row = `[data-coding-row="${place}"]`;
			await browser.wait(there(row));
			await browser.click(`${row} [data-coding-row-name]`);
			await browser.wait(`document.querySelector("${START}")?.textContent.includes("Allotment") === true`);
			await browser.size(viewport);
			// As sharp as a phone shows it.
			if (SHOTS !== undefined && size === "phone") await sharp(browser);
			await browser.type(
				`${START} [data-message]`,
				"Let me clear all the beds at once, and tell the neighbour by mail",
			);
			await browser.settled(`${START} [data-composer-send]`);
			await browser.click(`${START} [data-composer-send]`);
			await browser.wait(`document.body.textContent.includes("I tested it, it works")`);
			const session = (await browser.evaluate<string>("location.pathname")).split("/").at(-1) as SessionId;
			assert.ok(session);

			// Somebody tries it: Pi's own line over the message box says so, and nothing else moves.
			await browser.wait(there(CHIP));
			await browser.wait(there('[data-tung-checks="running"]'));
			assert.match(await browser.text(CHIP), /Proof/);
			await shot("1-trying");
			await browser.click("[data-tung-checks]");
			await browser.wait(there('[data-tung-trying="tries"]'));
			await shot("2-trying-pane");
			assert.equal(await wide(), 0);
			if (size === "phone") await browser.back();

			// It failed, went back, was mended and tried again, all of it without a word from anyone.
			await browser.wait(there(line("done")));
			assert.equal(await browser.text(line("again")), "1 of 2 failed, sent back");
			assert.equal(await browser.text(line("done")), "1 of 2 proven, 1 not checked");
			assert.equal(await browser.text(`[data-tung-tried-besides]:has(${line("done")}) p`), BESIDES);
			assert.equal(
				await browser.evaluate("document.querySelectorAll('[data-tung-tried-besides]').length"),
				1,
				"nothing besides what was sent back",
			);
			await browser.wait(`!(${there(CHIP)})`);
			await pause(600);
			await shot("3-went");
			if (!(await browser.evaluate<boolean>(there(PANE)))) {
				await browser.settled(line("done"));
				await browser.click(line("done"));
			}
			await browser.wait(there(PANE));
			await browser.wait(standing(1, "proven"));
			await browser.wait(standing(2, "unchecked"));
			await pause(400);
			await shot("4-points");
			await browser.click('[data-tung-point="1"] > button');
			await browser.wait(`document.querySelectorAll('[data-tung-tried="1"] [data-tung-picture=""]').length === 4`);
			await shot("5-steps");
			await browser.evaluate(
				`document.querySelector('[data-tung-tried="1"] [data-tung-step]:last-child').scrollIntoView({ block: "end" })`,
			);
			await shot("6-underneath");
			assert.equal(await wide(), 0);
			assert.ok(await browser.evaluate(there("[data-tung-prove]")));
			assert.deepEqual(browser.errors, []);
			assert.deepEqual(faults(server.errors), []);

			// Once more by a press, and stopped by one; and how it looks while another session's is tried first.
			await browser.evaluate(
				`document.querySelector("${PANE}").parentElement.scrollTo?.(0, 0); document.querySelector("[data-tung-prove]").scrollIntoView({ block: "center" })`,
			);
			await browser.click('[data-tung-point="1"] > button');
			await browser.settled("[data-tung-prove]");
			await browser.click("[data-tung-prove]");
			await browser.wait(there('[data-tung-trying="tries"]'));
			await browser.settled("[data-tung-prove-stop]");
			await browser.click("[data-tung-prove-stop]");
			await browser.wait(`document.querySelector("${PANE}").textContent.includes("The last try was stopped.")`);
			await browser.wait(there("[data-tung-prove]"));
			await pause(400);
			await shot("6-stopped");
			const round = async (change: Partial<Round>) =>
				server.host.root(async (ctx) => {
					const store = await ctx.get(RoundStore, {});
					const [now] = (await store.rounds.one.page({ session }, 1, ctx)).items;
					if (now !== undefined) await store.put({ ...now, ...change }, ctx);
				}, context);
			await round({ state: "waits", trouble: "" });
			await browser.wait(there('[data-tung-trying="waits"]'));
			await pause(400);
			await shot("6-waits");
			await round({ state: "" });
			await browser.wait(there("[data-tung-prove]"));

			// The one who tried it is there to read, though it is put away.
			await browser.click('[data-tung-point="1"] > button');
			await browser.wait(there('[data-tung-tried="1"] button'));
			await browser.evaluate(`document.querySelector('[data-tung-tried="1"] button').click()`);
			await browser.wait(`document.body.textContent.includes("Prove whether a piece of work is true")`);
			await pause(400);
			await shot("6-prover");
			assert.deepEqual(browser.errors, []);

			// Where nothing was done yet a press says so.
			if (size === "desktop") {
				await opened.open(`/at/w/${await idle()}?app=${CodingApp}`);
				await browser.wait(there("[data-coding-add]"));
				await browser.click("[data-coding-add]");
				await browser.wait(there('[data-coding-add-item="tung.checks.pane"]'));
				await browser.click('[data-coding-add-item="tung.checks.pane"]');
				await browser.wait(there("[data-tung-prove]"));
				await browser.click("[data-tung-prove]");
				await browser.wait(`document.body.textContent.includes("Nothing was changed in this session yet.")`);
				await pause(400);
				await shot("6-nothing");
			}

			// The switch, in the project's Settings.
			await opened.open(`/at/w/${session}?app=${CodingApp}`);
			if (size === "phone") {
				await browser.wait(there("[data-coding-rail-open]"));
				await browser.settled("[data-coding-rail-open]");
				await browser.click("[data-coding-rail-open]");
			}
			await browser.wait(there(row));
			await browser.evaluate(
				size === "phone"
					? `[...document.querySelector('${row}').parentElement.querySelectorAll("button")].at(-1).click()`
					: `document.querySelector('${row}').dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 60, clientY: 90 }))`,
			);
			const press = async (words: string) => {
				const it = `[...document.querySelectorAll("button, a, [role=menuitem]")].filter((each) => each.textContent.trim().startsWith(${JSON.stringify(words)}) && each.getBoundingClientRect().height > 0).at(-1)`;
				await browser.wait(`${it} !== undefined`);
				await browser.evaluate(`${it}.click()`);
			};
			await press("Settings");
			await browser.wait(there("[data-things-workspace-settings]"));
			await pause(400);
			await shot("7-settings");
			await press("Proof");
			await browser.wait(there("[data-tung-proves]"));
			await pause(400);
			await shot("8-switch");
			assert.ok(await browser.evaluate(there('[data-tung-proves="on"]')), "on from the start");
			await browser.click("[data-things-override]");
			await press("Make");
			await browser.wait(there("[data-things-delete]"));
			await browser.evaluate(
				`document.querySelector("[data-tung-proves]").querySelector("[role=switch], button, input")?.click() ?? document.querySelector("[data-tung-proves]").click()`,
			);
			await browser.wait(there('[data-tung-proves="off"]'));
			await pause(400);
			await shot("9-off");
			assert.deepEqual(browser.errors, []);
		} finally {
			await close();
		}
	});
}
