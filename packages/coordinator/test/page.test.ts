// The app in a browser on a real server with faux models, on a phone and a desktop: three coordinators with work of
// different kinds (`kinds-of-work.ts`). What a person does there goes through the page. `COORDINATOR_SHOTS=<folder>` keeps
// pictures, `COORDINATOR_BESIDE=studio,replies` has other plugins of this repository on beside it, and
// `COORDINATOR_DARK=1` has it dark. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type SessionId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	BROWSER_SKIP,
	type Browser,
	DESKTOP,
	owner as machineOwner,
	type OpenedPage,
	openPage,
	PHONE,
	person,
	TEST_MODEL_PROVIDER,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { type Cafe, cafe, shop, trip } from "./kinds-of-work.ts";
import {
	coordinatorAnswering,
	folderOf,
	modelAnswering,
	newSession,
	pluginCopy,
	saidIn,
	startOn,
	type Tea,
	type World,
	worldOf,
} from "./world.ts";

const SHOTS = process.env.COORDINATOR_SHOTS;
const BESIDE = (process.env.COORDINATOR_BESIDE?.split(",") ?? []).filter((name) => name !== "");
const STUDIO = BESIDE.includes("studio");
const HOME = "/?app=tung.coordinator.app";

const shown = (selector: string) =>
	`[...document.querySelectorAll(${JSON.stringify(selector)})].some((each) => each.checkVisibility({ visibilityProperty: true, opacityProperty: true }))`;
const row = (session: SessionId) => `[data-coordinator-thread-row="${session}"]`;
const tab = (name: string) => `[data-coordinator-tab="${name}"]`;
const act = (name: string) => `[data-coordinator-act="${name}"]`;
const chatOf = (session: SessionId) => `[data-transcript-session="${session}"]`;
const ASKS = "[data-coordinator-chat-asks]";
const NARROW = "document.documentElement.scrollWidth <= document.documentElement.clientWidth";

type Test = {
	readonly page: OpenedPage;
	readonly b: Browser;
	readonly shot: (name: string) => Promise<void>;
	readonly wide: string;
};

/** Runs `test` on a page of its own at `viewport`, as whom `who` makes. */
async function on(
	viewport: Viewport,
	who: Parameters<typeof openPage>[0]["as"],
	test: (at: Test) => Promise<void>,
): Promise<void> {
	const plugin = await pluginCopy();
	// Another repository's plugin by its folder.
	const beside = BESIDE.map((name) =>
		name.startsWith("/") ? name : fileURLToPath(new URL(`../../${name}/`, import.meta.url)),
	);
	const page = await openPage(
		{
			plugins: [plugin, ...beside, TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: who,
			viewport,
			colorScheme: process.env.COORDINATOR_DARK ? "dark" : "light",
		},
		context,
	);
	const b = page.browser;
	const wide = viewport === PHONE ? "phone" : "desktop";
	const shot = async (name: string) => {
		if (SHOTS === undefined) return;
		await mkdir(SHOTS, { recursive: true });
		await new Promise((done) => setTimeout(done, 700));
		const clip = await b.evaluate<object>("({ x: 0, y: 0, width: innerWidth, height: innerHeight, scale: 2 })");
		const { data } = (await b.call("Page.captureScreenshot", { format: "png", clip })) as { readonly data: string };
		await writeFile(join(SHOTS, `${wide}-${name}.png`), Buffer.from(data, "base64"));
	};
	// What it stands at when it hangs.
	const stuck = setTimeout(() => void shot("stuck").catch(() => undefined), 55_000);
	try {
		await test({ page, b, shot, wide });
		assert.deepEqual(b.errors, []);
	} finally {
		clearTimeout(stuck);
		await page.close(context);
		await rm(plugin, { recursive: true, force: true });
	}
}

/** That the curves of the chat are there to see, and lead from line to line: threads given work under it, a report over it. */
async function standsBetween(b: Browser): Promise<void> {
	await b.wait(`document.querySelectorAll("[data-coordinator-handed] a").length === 4`);
	const found = await b.evaluate<Readonly<Record<string, number | string>>>(`(() => {
		const line = (at) => { const words = document.createRange(); words.selectNodeContents(document.querySelector(at)); return words.getClientRects()[0]; };
		const words = line("[data-coordinator-about] [data-transcript-markdown] p");
		const before = line("[data-coordinator-leads] strong");
		const other = [...document.querySelectorAll("[data-transcript-answer] p")][0].getBoundingClientRect();
		const report = document.querySelector("[data-coordinator-leads] [data-coordinator-report]");
		return {
			left: words.left - other.left,
			under: words.top - before.bottom,
			curve: getComputedStyle(report, "::before").borderInlineStart,
			hook: getComputedStyle(document.querySelector("[data-coordinator-handed]"), "::before").borderInlineStart,
		};
	})()`);
	assert.equal(found.left, 0, "the words keep the whole width");
	assert.ok(Number(found.under) >= 4 && Number(found.under) <= 16, `right under it, not ${found.under} below`);
	for (const line of [found.curve, found.hook]) assert.match(String(line), /^1px solid (?!rgba\(0, 0, 0, 0\))/);
}

/** With Studio on, that every icon shown in `where` is of its thin set, or drawn in lines as that is. */
async function thinIn(b: Browser, where: string): Promise<void> {
	if (!STUDIO) return;
	const thick = await b.evaluate<readonly string[]>(
		`[...document.querySelectorAll(${JSON.stringify(where)} + " svg:not([data-studio-creature], [data-studio-creature] svg)")]
			.filter((svg) => svg.checkVisibility() && svg.closest("[inert]") === null)
			.filter((svg) => svg.querySelector("path") !== null && svg.getAttribute("fill") !== "none")
			.filter((svg) => [...svg.querySelectorAll("path")].some((path) => !path.hasAttribute("data-studio-thin")))
			.map((svg) => svg.parentElement.closest("[class], [data-coordinator-act]")?.outerHTML.slice(0, 200) ?? "")`,
	);
	assert.deepEqual(thick, [], `icons of another weight in ${where}`);
}

/** That the curve before `at` ends at the middle of the first line of what it leads to, the first `to` in it. */
async function hooked(b: Browser, at: string, to: string): Promise<void> {
	await b.wait(`document.querySelector(${JSON.stringify(`${at} ${to}`)}) !== null`);
	const found = await b.evaluate<{ readonly end: number; readonly line: number }>(`(() => {
		const from = document.querySelector(${JSON.stringify(at)});
		const hook = getComputedStyle(from, "::before");
		const top = from.getBoundingClientRect().top;
		const words = document.createRange();
		words.selectNodeContents(from.querySelector(${JSON.stringify(to)}));
		const line = words.getClientRects()[0];
		return {
			end: Number.parseFloat(hook.top) + Number.parseFloat(hook.height) - 0.5,
			line: (line.top + line.bottom) / 2 - top,
			alone: from.dataset.transcriptAlone, lh: getComputedStyle(from).lineHeight, box: hook.boxSizing,
		};
	})()`);
	assert.ok(
		Math.abs(found.end - found.line) <= 1,
		`the curve of ${at} ends beside its line: ${JSON.stringify(found)}`,
	);
}

/** Answers the first question shown in `where` with its first choice. */
async function answer(b: Browser, where: string): Promise<void> {
	await b.evaluate(`document.querySelector('${where} :is([role=radio], input[type=radio])').click()`);
	await b.click(`${where} button[type=submit]`);
}

const run = { timeout: 60_000, skip: BROWSER_SKIP };

describe("the app", { concurrency: 2 }, () => {
	it("goes on a phone from the list to a chat, its threads and what they made, and back", run, () =>
		on(PHONE, machineOwner, async ({ page, b, shot }) => {
			const world = await worldOf(page.server);
			await trip(world);
			await shop(world, "/tmp");
			const at = await cafe(world);

			// The list: what waits first, with what is asked, then what is at work.
			await page.open(HOME);
			await b.wait(shown(`[data-coordinator-place="${at.place}"] [data-coordinator-waits]`));
			await b.wait(shown("[data-coordinator-works]"));
			assert.match(await b.text("[data-coordinator-place]"), /^Corner CaféShould the menu have food too/);
			assert.equal(await b.evaluate(NARROW), true);
			await shot("1-list");

			// A press opens the chat, with the question over the message box.
			await b.click(`[data-coordinator-place="${at.place}"]`);
			await b.wait(shown(`${chatOf(at.session)} ${ASKS}`));
			assert.equal(await b.evaluate(NARROW), true);
			await shot("2-chat");
			// The line under the chosen tab is there to see, with room under it before the chat.
			const gap = await b.evaluate<number>(`(() => {
				const list = document.querySelector('[data-coordinator-tab="chat"]').parentElement.getBoundingClientRect();
				const over = document.elementFromPoint(list.left + 10, list.bottom - 1).closest("[data-transcript]") !== null;
				return over ? -1 : document.querySelector("[data-transcript]").getBoundingClientRect().top - list.bottom;
			})()`);
			assert.ok(gap >= 6, `${gap} under the tabs`);
			const lines = await b.evaluate<readonly number[]>(
				`[...document.querySelectorAll("[data-coordinator-report]")].map((each) => each.getBoundingClientRect().height)`,
			);
			assert.equal(lines.length, 2);
			for (const high of lines) assert.ok(high <= 30, `a report is one line, not ${high} high`);
			// The last of both reports leads to the coordinator's words about them, which keep the whole width.
			await b.wait(`document.querySelectorAll("[data-coordinator-leads] + [data-coordinator-about]").length === 1`);
			await standsBetween(b);
			// Its press unfolds all of it, with the way to what it made.
			await b.evaluate(`document.querySelector('[data-coordinator-report="${at.prices}"] button').click()`);
			await b.wait(shown(`[data-coordinator-report="${at.prices}"] [data-coordinator-made]`));
			await shot("3-report");
			await b.evaluate(`document.querySelector('[data-coordinator-report="${at.prices}"] button').click()`);

			// The threads, one press away: the same question once, under its thread.
			await b.click(tab("threads"));
			await b.wait(shown(`${row(at.menu)} [data-coordinator-request]`));
			assert.equal(await b.evaluate(shown(ASKS)), false, "once on the screen");
			const groups = await b.evaluate<string[]>(
				`[...document.querySelectorAll("[data-coordinator-group]")].map((group) => group.dataset.coordinatorGroup)`,
			);
			assert.deepEqual(groups, ["artifacts", "waiting", "unread", "failed", "working", "resolved"]);
			assert.equal(await b.text('[data-coordinator-fold="working"]'), "Working · 1");
			// What was made, as pictures over all, and under the thread that made it.
			await b.wait(`document.querySelectorAll("[data-coordinator-artifact]").length === 2`);
			await b.wait(
				`[...document.querySelectorAll("[data-coordinator-artifact] [inert]")].some((each) => each.textContent.includes("Dalat Farm"))`,
			);
			await b.wait(`document.querySelectorAll('${row(at.prices)} [data-coordinator-thread-thing]').length === 2`);
			assert.equal(await b.evaluate(NARROW), true);
			await hooked(b, "[data-coordinator-thread-made]", "a");
			// The pictures it showed in its answer, large at a press.
			await b.wait(
				`document.querySelectorAll('${row(at.prices)} [data-coordinator-thread-pictures] img').length === 2`,
			);
			await b.evaluate(
				`document.querySelector("[data-coordinator-thread-pictures]").scrollIntoView({ block: "center" })`,
			);
			await shot("4-pictures");
			await b.click("[data-coordinator-thread-pictures] button");
			await b.wait(shown("[data-coordinator-picture]"));
			await shot("4-picture-large");
			await b.back();
			await b.wait(`document.querySelector("[data-coordinator-picture]") === null`);
			assert.match(await b.text(row(at.reader)), /Send a message to try again/);
			await b.wait(
				`document.querySelector('${row(at.permits)}').textContent.includes("Step 2 of 4 · Read the city's rules")`,
			);
			await shot("4-threads");
			// A search finds a thread by its name and by what it made, also one done with.
			const listed = `[...document.querySelectorAll("[data-coordinator-thread-row]")].filter((each) => each.checkVisibility()).map((each) => each.dataset.coordinatorThreadRow)`;
			for (const [words, thread] of [
				["cup costs", at.prices],
				["colour", at.sign],
			] as const) {
				await b.type("[data-coordinator-search]", words);
				await b.wait(`JSON.stringify(${listed}) === ${JSON.stringify(JSON.stringify([thread]))}`);
				if (thread === at.sign) await shot("4-search");
				await b.evaluate(
					`(() => { const field = document.querySelector("input[data-coordinator-search], [data-coordinator-search] input"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, ""); field.dispatchEvent(new Event("input", { bubbles: true })); })()`,
				);
			}
			await b.wait(`${listed}.length === 4`);

			// A thread opens in the app; Resolve is behind its name; its way back leads to the threads.
			await b.click(`${row(at.prices)} a`);
			await b.wait(shown(`[data-coordinator-thread="${at.prices}"] [data-composer-field]`));
			await b.wait(shown("[data-coordinator-name]"));
			await shot("5-thread");
			await b.click("[data-coordinator-name]");
			await b.wait(shown(act("resolve")));
			await shot("6-thread-acts");
			await b.click(act("resolve"));
			await b.wait(`document.querySelector('[data-coordinator-resolved="yes"]') !== null`);
			await b.wait(shown("[data-tung-done]"));
			await shot("7-resolved");
			await b.click("[data-coordinator-back]");
			await b.wait(shown("[data-coordinator-overview]"));
			assert.equal(await b.evaluate(shown(row(at.prices))), false, "folded away");
			await b.click('[data-coordinator-fold="resolved"]');
			await b.wait(shown(`[data-coordinator-group="resolved"] ${row(at.prices)}`));

			// What they made is as near.
			await b.click(tab("context"));
			await b.wait(`document.querySelectorAll("[data-coordinator-result]").length === 2`);
			await shot("8-context");
			await b.evaluate(
				`[...document.querySelectorAll("[data-coordinator-result]")].find((each) => each.textContent.includes("Supplier prices")).click()`,
			);
			await b.wait(`document.body.textContent.includes("Dalat Farm is the cheapest")`);
			await shot("9-document");
			await b.back();
			await b.wait(shown("[data-coordinator-result]"));

			// Answered in the chat, the card is gone everywhere, and the thread goes on.
			await b.click(tab("chat"));
			await b.wait(shown(ASKS));
			await answer(b, ASKS);
			await saidIn(world, at.menu, (text) => text.includes("twelve drinks"), "the answer taken up");
			await b.wait(`!${shown(ASKS)}`);
			await b.wait(`document.querySelectorAll("[data-coordinator-report]").length === 3`);
			// The coordinator has nothing to add to it, and with Studio on that takes no room.
			await saidIn(world, at.session, (text) => text.includes("✓"), "nothing to add");
			assert.equal(
				await b.evaluate(`document.querySelectorAll("[data-coordinator-leads]").length`),
				1,
				"a tick is no answer to lead to",
			);
			if (STUDIO) await b.wait(`document.querySelector("[data-studio-no-room] [data-transcript-answer]") !== null`);
			await shot("10-answered");
			await b.click("[data-coordinator-name]");
			await b.wait(shown(act("goal")));
			await shot("11-acts");
			await b.click(act("goal"));
			await b.wait(shown("[data-coordinator-settings]"));
			await shot("12-goal");
		}),
	);

	it("keeps the chat's place and what is written while a phone shows the threads", run, () =>
		on(PHONE, machineOwner, async ({ page, b }) => {
			const world = await worldOf(page.server);
			const at = await cafe(world);
			await page.open(`/at/w/${at.place}`);
			const field = `${chatOf(at.session)} [data-composer-field] :is([contenteditable], textarea)`;
			await b.wait(`document.querySelector('${field}') !== null`);
			if (STUDIO) await b.click("[data-studio-write]");
			await b.type(field, "Ask Dalat Farm");
			await b.click(tab("threads"));
			await b.wait(shown(row(at.menu)));
			await b.click(`${row(at.menu)} a`);
			await b.wait(shown(`[data-coordinator-thread="${at.menu}"]`));
			await b.click("[data-coordinator-back]");
			await b.wait(shown(tab("chat")));
			await b.click(tab("chat"));
			await b.wait(shown(`${chatOf(at.session)} [data-composer-field]`));
			assert.match(await b.evaluate<string>(`document.querySelector('${field}').textContent`), /Ask Dalat Farm/);
		}),
	);

	it("goes between the tabs on a phone by a swipe, and from the first back to the list", run, () =>
		on(PHONE, machineOwner, async ({ page, b, shot }) => {
			const world = await worldOf(page.server);
			const at = await cafe(world);
			await page.open(`/at/w/${at.place}`);
			const now = `document.querySelector('[data-coordinator-tab][aria-selected="true"]')?.dataset.coordinatorTab`;
			const settled = `!document.documentElement.hasAttribute("data-swipe-settling")`;
			await b.wait(`${now} === "chat"`);
			// Half way, the ground of Chat lies half way to Threads, where Studio gives the tab shown one.
			const touch = (type: string, x?: number) =>
				b.call("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: 500 }] });
			await touch("touchStart", 330);
			for (const x of [310, 280, 250, 220, 190]) await touch("touchMove", x);
			if (STUDIO)
				await b.wait(`(() => {
					const [chat, threads] = ["chat", "threads"].map((tab) => document.querySelector('[data-coordinator-tab="' + tab + '"]').getBoundingClientRect().left);
					const at = document.querySelector("[data-studio-tabs] [aria-hidden='true'][style*='absolute']")?.getBoundingClientRect().left;
					return at > chat + 4 && at < threads - 4;
				})()`);
			if (process.env.TAB_SHOTS) await b.screenshot(`${process.env.TAB_SHOTS}/coordinator-mid-swipe.png`);
			for (const x of [140, 90, 30]) await touch("touchMove", x);
			await touch("touchEnd");
			await b.wait(`${now} === "threads" && ${settled}`);
			await b.wait(shown(row(at.menu)));
			await shot("swiped-to-threads");
			await b.swipe(330, 500, 30, 505);
			await b.wait(`${now} === "context" && ${settled}`);
			await b.swipe(60, 500, 360, 505);
			await b.wait(`${now} === "threads" && ${settled}`);
			await b.swipe(60, 500, 360, 505);
			await b.wait(`${now} === "chat" && ${settled}`);
			// A short or steep move is no swipe.
			await b.swipe(300, 300, 260, 600);
			await b.swipe(200, 500, 170, 500);
			await b.wait(settled);
			assert.equal(await b.evaluate(now), "chat");
			// Right on the first, the list, as its back button.
			await b.swipe(60, 500, 360, 505);
			await b.wait(
				`!document.querySelector('[data-coordinator-screen]') && !!document.querySelector('[data-coordinator-home]')`,
			);
			// In a thread, right goes back to the threads, as its back button.
			await page.open(`/at/w/${at.place}`);
			await b.wait(`${now} === "chat"`);
			await b.click(tab("threads"));
			await b.wait(shown(row(at.menu)));
			await b.click(`${row(at.menu)} a`);
			await b.wait(shown(`[data-coordinator-thread="${at.menu}"]`));
			await b.swipe(60, 500, 360, 505);
			await b.wait(`${now} === "threads" && !document.querySelector('[data-coordinator-thread="${at.menu}"]')`);
		}),
	);

	for (const viewport of [PHONE, DESKTOP])
		it(
			`makes one with a name and what it is for, in a folder of its own, on ${viewport === PHONE ? "a phone" : "a desktop"}`,
			run,
			() =>
				on(viewport, machineOwner, async ({ page, b, shot }) => {
					const world = await worldOf(page.server);
					await startOn(world, await modelAnswering(world, ["Hi."]));
					await page.open(HOME);
					await b.wait(shown("[data-page-act]"));
					await shot("20-none");
					await b.click("[data-page-act]");
					await b.wait(shown("[data-coordinator-make]"));
					await b.wait(shown("[data-coordinator-where] [data-sessions-location]"));
					// The field's ring is whole, not cut by the sheet's edge.
					const room = await b.evaluate<number>(`(() => {
						const field = document.querySelector("[data-coordinator-make-name]").getBoundingClientRect();
						return field.top - document.querySelector("[data-coordinator-make]").parentElement.getBoundingClientRect().top;
					})()`);
					assert.ok(room >= 4, `${room} over the name's field`);
					await shot("20-make-empty");
					await b.click("[data-coordinator-where] [data-sessions-location]");
					await b.wait(shown("[role=option]"));
					await shot("20-make-folder");
					await b.evaluate(
						`[...document.querySelectorAll("[role=option]")].find((each) => each.textContent.includes("Home")).click()`,
					);
					await b.wait(`!${shown("[role=option]")}`);
					await b.wait(`!document.querySelector("[data-coordinator-where]").textContent.includes("Scratch")`);
					await b.type("[data-coordinator-make-name]", "Corner Café");
					await b.type("[data-coordinator-goal]", "Open the café on 3 March: suppliers, menu, permits, prices.");
					await shot("21-make");
					await b.click("[data-coordinator-make-go]");
					await b.wait(shown("[data-coordinator-first]"));
					await b.wait(`document.querySelector("[data-coordinator-screen] [data-composer]") !== null`);
					await shot("22-new");
					// It works in the folder that was picked.
					const place = await b.evaluate<WorkspaceId>(`location.pathname.split("/").at(-1)`);
					assert.deepEqual(await folderOf(world, place), await realpath(page.server.home));
					// Something to begin with can be put there before a word is said.
					await b.click(tab("context"));
					await b.wait(shown("[data-coordinator-add]"));
					await b.click("[data-coordinator-add]");
					await b.wait(shown("[data-coordinator-adds]"));
					await shot("23-add");
					await b.click('[data-coordinator-add-kind$="document"]');
					await b.wait(`document.querySelector("[data-coordinator-context]") === null`);
					await shot("25-document");
					await b.back();
					await b.wait(shown("[data-coordinator-result]"));
					await shot("26-context");
					// A folder and a file on the machine, by Pi's pickers: the agents are told where they are.
					const notes = await mkdtemp(join(await realpath(page.server.home), "notes-"));
					try {
						await mkdir(join(notes, "Reports"));
						await writeFile(join(notes, "Corner Café.md"), "# Corner Café");
						const home = dirname(notes);
						const at = (folder: string) => `[data-files-picker-at="${folder}"]`;
						const pick = async (
							kind: "file" | "folder",
							steps: readonly (readonly [folder: string, name: string])[],
						) => {
							await b.click("[data-coordinator-add]");
							await b.wait(shown("[data-coordinator-adds]"));
							// Pressed in the page, as the sheet is still on its way in.
							await b.evaluate(`document.querySelector('[data-coordinator-add-kind="${kind}"]').click()`);
							await b.wait(shown(`[data-files-picker="${kind}"]`));
							for (const [folder, name] of steps) {
								await b.wait(shown(at(folder)));
								// A phone takes no second press right after the first.
								await new Promise((done) => setTimeout(done, 500));
								const find = `[...document.querySelectorAll('[data-files-picker] button')].find((each) => each.textContent.trim().startsWith(${JSON.stringify(name)}))`;
								await b.wait(`${find} !== undefined`);
								await b.evaluate(`${find}.click()`);
							}
						};
						await pick("file", [[home, basename(notes)]]);
						await b.wait(shown(at(notes)));
						await shot("27-pick");
						await b.evaluate(
							`[...document.querySelectorAll('[data-files-picker] button')].find((each) => each.textContent.includes("Corner Café.md")).click()`,
						);
						await b.wait(shown('[data-coordinator-source="file"]'));
						await pick("folder", [
							[home, basename(notes)],
							[notes, "Reports"],
							[join(notes, "Reports"), "Use "],
						]);
						await b.wait(shown('[data-coordinator-source="folder"]'));
						assert.match(await b.text('[data-coordinator-source="folder"]'), /^Reports.*Reports$/s);
						assert.equal(await b.evaluate(NARROW), true);
						await shot("28-sources");
						// Its words, to change or remove.
						await b.click('[data-coordinator-source="file"]');
						await b.wait(shown("[data-instructions-text]"));
						await shot("29-source");
						await b.back();
						await b.wait(shown('[data-coordinator-source="file"]'));
						// All else Pi can add is one step on, and stands in the list too.
						await b.click("[data-coordinator-add]");
						await b.wait(shown("[data-coordinator-adds]"));
						await b.evaluate(`document.querySelector('[data-coordinator-add-kind="other"]').click()`);
						await b.wait(shown("[data-things-add-thing][data-things-held] button"));
						await shot("30-more");
						await b.type("[data-things-add-query] input, input[data-things-add-query]", "instructions");
						const offer = `[...document.querySelectorAll("[data-things-add-thing] button")].find((each) => each.textContent.startsWith("Instructions"))`;
						await b.wait(`${offer} !== undefined`);
						await b.evaluate(`${offer}.click()`);
						await b.wait(shown("[data-instructions-make]"));
						await b.type("[data-instructions-make]", "Answer in German.");
						await shot("31-instructions");
						await b.evaluate(
							`[...document.querySelectorAll("button")].find((each) => each.textContent.trim() === "Make").click()`,
						);
						await b.wait(`document.querySelector("[data-things-add-thing]") === null`);
						await b.wait(shown('[data-coordinator-source="pi.prompt.instructions"]'));
						await shot("32-more-added");
					} finally {
						await rm(notes, { recursive: true, force: true });
					}
				}),
		);

	it("has the chat beside the threads on a desktop, the question once", run, () =>
		on(DESKTOP, machineOwner, async ({ page, b, shot }) => {
			const world = await worldOf(page.server);
			await trip(world);
			await shop(world, "/tmp");
			const at = await cafe(world);
			await page.open(HOME);
			await b.wait(shown(`[data-coordinator-place="${at.place}"] [data-coordinator-waits]`));
			await b.wait(shown("[data-coordinator-works]"));
			await shot("1-list");
			await page.open(`/at/w/${at.place}`);
			await b.wait(shown(`${row(at.menu)} [data-coordinator-request]`));
			await b.wait(shown(chatOf(at.session)));
			assert.equal(
				await b.evaluate(`document.querySelector("${ASKS}") === null`),
				true,
				"it stands beside the chat",
			);
			await standsBetween(b);
			await shot("2-chat");

			await b.click(`${row(at.prices)} a`);
			await b.wait(shown(`[data-coordinator-thread="${at.prices}"] [data-composer]`));
			await b.wait(shown(ASKS));
			await shot("3-thread");
			await b.type(
				`[data-coordinator-thread="${at.prices}"] :is([data-composer] [contenteditable], textarea)`,
				"And with oat milk?",
			);
			await b.enter();
			await saidIn(world, at.prices, (text) => text.includes("With oat milk"), "the thread's answer");
			await b.click(`[data-coordinator-thread="${at.prices}"] [data-coordinator-name]`);
			await b.wait(shown(act("resolve")));
			await shot("4-thread-acts");
			await b.click(act("resolve"));
			await b.wait(`document.querySelector('[data-coordinator-resolved="yes"]') !== null`);
			await b.click(`[data-coordinator-thread="${at.prices}"] [data-coordinator-back]`);
			await b.wait(shown("[data-coordinator-overview]"));
			await b.wait(shown(`${row(at.menu)} button[type=submit]`));
			await answer(b, row(at.menu));
			await saidIn(world, at.menu, (text) => text.includes("twelve drinks"), "the answer taken up");
			await b.wait(`document.querySelector("[data-coordinator-request]") === null`);

			await b.click(tab("context"));
			await b.wait(shown("[data-coordinator-result]"));
			await shot("5-context");
			await b.click("[data-coordinator-title] [data-coordinator-name]");
			await b.wait(shown(act("new")));
			await shot("6-acts");
			await b.click(act("new"));
			await b.wait(shown(`[data-coordinator-screen] [data-coding-start-composer]`));
			await shot("7-new-thread");
			await b.back();
			await b.wait(shown("[data-coordinator-result]"));

			// Coding doesn't list them a second time.
			await page.open(`/?app=${CodingApp}`);
			await b.wait(shown("[data-coding-row]"));
			assert.equal(await b.evaluate(shown(`[data-coding-row="${at.place}"]`)), false);
			if (!STUDIO) return;
			await page.open("/");
			await b.wait(shown(`[data-studio-card$="/${at.place}"]`));
			await shot("8-home");
		}),
	);

	for (const viewport of [PHONE, DESKTOP])
		it(
			`keeps what was made as a tab, and takes a scheduled task, on ${viewport === PHONE ? "a phone" : "a desktop"}`,
			run,
			() =>
				on(viewport, machineOwner, async ({ page, b, shot }) => {
					const world = await worldOf(page.server);
					const at = await cafe(world);
					const adds = (kind: string) => `[data-coordinator-add-kind="${kind}"]`;
					await page.open(`/at/w/${at.place}/-/~threads`);
					await b.wait(shown("[data-coordinator-overview]"));
					await b.click("[data-coordinator-plus]");
					await b.wait(shown(adds("view")));
					await b.settled("[data-coordinator-adds]");
					await shot("plus-1-menu");
					await thinIn(b, "[data-coordinator-adds]");
					await thinIn(b, "[data-coordinator-screen]");
					await b.click(adds("view"));
					await b.wait(`document.querySelectorAll("[data-coordinator-add-kind]").length === 2`);
					await b.settled("[data-coordinator-adds]");
					await b.evaluate(
						`[...document.querySelectorAll("[data-coordinator-add-kind]")].map((each) => each.closest("button, a") ?? each.querySelector("button, a")).find((each) => each.textContent.includes("Supplier prices")).click()`,
					);
					await b.wait(shown("[data-coordinator-kept]"));
					await b.wait(
						`document.querySelector("[data-coordinator-kept]").textContent.includes("Dalat Farm is the cheapest")`,
					);
					assert.equal(await b.evaluate(NARROW), true);
					await shot("plus-2-tab");
					// It is there on every tab, and leads back to itself.
					await b.click(tab("context"));
					await b.wait(shown("[data-coordinator-context]"));
					await b.click("[data-coordinator-view]");
					await b.wait(shown("[data-coordinator-kept]"));
					await b.click("[data-coordinator-plus]");
					await b.wait(shown(adds("close")));
					await b.settled("[data-coordinator-adds]");
					await b.click(adds("close"));
					await b.wait(`document.querySelector("[data-coordinator-view]") === null`);
					await b.wait(shown("[data-coordinator-overview]"));
					if (!BESIDE.some((name) => name.includes("automation"))) return;
					await b.click("[data-coordinator-plus]");
					await b.wait(shown(adds("scheduled")));
					await b.settled("[data-coordinator-adds]");
					await b.click(adds("scheduled"));
					await b.wait(shown("[data-automation-make] textarea"));
					await b.settled("[data-automation-make] textarea");
					await b.type("[data-automation-make] textarea", "Check the permits page for news");
					await shot("plus-3-schedule");
					await b.evaluate(
						`[...document.querySelectorAll("button")].find((each) => each.textContent.trim() === "Make" && each.checkVisibility()).click()`,
					);
					await b.wait(shown("[data-coordinator-scheduled]"));
					await b.wait(`document.querySelector("[data-automation-make]") === null`);
					const order = await b.evaluate<string[]>(
						`[...document.querySelectorAll("[data-coordinator-group]")].map((group) => group.dataset.coordinatorGroup)`,
					);
					assert.deepEqual(order.slice(-3), ["working", "scheduled", "resolved"]);
					await b.evaluate(
						`document.querySelector("[data-coordinator-scheduled]").scrollIntoView({ block: "center" })`,
					);
					await shot("plus-4-scheduled");
					await b.click("[data-coordinator-scheduled]");
					await b.wait(`document.body.textContent.includes("Run now")`);
					await shot("plus-5-task");
					// On a desktop the last one is the task's, beside the chat.
					await b.evaluate(`[...document.querySelectorAll("[data-coordinator-back]")].at(-1).click()`);
					await b.wait(shown("[data-coordinator-scheduled]"));
				}),
		);

	it("shows a coordinator that stands in another one its own chat", run, () =>
		on(DESKTOP, machineOwner, async ({ page, b }) => {
			const world = await worldOf(page.server);
			const outer = await coordinatorAnswering(world, ["Hi."], { goal: "The outer goal" });
			const inner = await coordinatorAnswering(world, ["Hi."], { in: outer.place, goal: "The inner goal" });
			assert.notEqual(inner.coordinator, outer.coordinator);
			await page.open(`/at/w/${inner.place}`);
			await b.wait(shown(`[data-coordinator-screen] ${chatOf(inner.session)}`));
		}),
	);

	for (const viewport of [PHONE, DESKTOP])
		it(
			`shows a Viewer how things stand, and nothing they can't do, on ${viewport === PHONE ? "a phone" : "a desktop"}`,
			run,
			() => {
				let at: Cafe | undefined;
				const viewer: Parameters<typeof on>[1] = async (server) => {
					at = await cafe(await worldOf(server));
					return person(server, { name: "Vic", in: [at.place], role: "viewer" }, context);
				};
				return on(viewport, viewer, async ({ page, b, shot }) => {
					const { place, session, menu } = at!;
					await page.open(`/at/w/${place}`);
					await b.wait(shown(`${chatOf(session)} [data-transcript]`));
					await shot("30-viewer");
					if (viewport === PHONE) await b.click(tab("threads"));
					await b.wait(shown(`${row(menu)} [data-coordinator-state="waitsForAnswer"]`));
					await shot("31-viewer-threads");
					await b.click("[data-coordinator-title] [data-coordinator-name], [data-coordinator-name]");
					await b.wait(shown(act("share")));
					for (const other of ["new", "goal", "rename", "archive"])
						assert.equal(await b.evaluate(`document.querySelector('${act(other)}') === null`), true, other);
					for (const mine of ["row-resolve", "request", "chat-asks"])
						assert.equal(
							await b.evaluate(`document.querySelector("[data-coordinator-${mine}]") === null`),
							true,
							mine,
						);
				});
			},
		);

	it("gives a guest of one thread that thread alone, whatever address they come by", run, () => {
		let at: { readonly tea: Tea; readonly thread: SessionId } | undefined;
		// Everything is there before the page signs in as the guest.
		const guest: Parameters<typeof on>[1] = async (server) => {
			const world: World = await worldOf(server);
			const tea = await coordinatorAnswering(world, ["Hi."], { goal: "A secret goal" });
			const model = await modelAnswering(world, ["Hello."]);
			const thread = await newSession(world, tea.place, "Green tea", { model });
			await newSession(world, tea.place, "Black tea");
			at = { tea, thread };
			return person(server, { name: "Leo", in: [thread], role: "participant" }, context);
		};
		return on(DESKTOP, guest, async ({ page, b, shot }) => {
			const { tea, thread } = at!;
			await page.open(`/at/w/${thread}`);
			await b.wait(shown(`[data-coordinator-guest="${thread}"] [data-composer]`));
			await shot("32-guest");
			assert.doesNotMatch(await b.text("body"), /Black tea|secret goal/);
			// The rest of the workspace is Roam's to refuse.
			await page.open(`/at/w/${tea.place}`);
			await b.wait(shown("[data-things-not-available]"));
		});
	});
});
