// The line of a long command among what else stands over the message field: the subagents' bar, the agents' Admin, the
// lock, who has access, Share, a queued message. Nothing is ever drawn over anything, at every width, with and without
// Studio; where the line has no room it isn't there. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN;
// LIMITS_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, NO_TIME, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	person,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const TESTS = `await tools.bash({ command: "sleep 60 # npm test" });`;
const SPAWN = `try { await tools.pi__subagents__tools__spawn({ name: "Archive reader", task: "Read." }); } catch {}`;

type Box = {
	readonly what: string;
	readonly left: number;
	readonly right: number;
	readonly top: number;
	readonly bottom: number;
};
type Seen = {
	readonly line: Box | null;
	readonly others: readonly Box[];
	readonly wide: boolean;
	readonly end: number;
};

/** The line, and every word and icon drawn in the dock beside it. */
const SEE = `(() => {
	const dock = document.querySelector("[data-coding-session] [data-main-foot]");
	const line = dock.querySelector("[data-limits-long]");
	const box = (what, one) => { const { left, right, top, bottom } = one.getBoundingClientRect(); return { what, left, right, top, bottom }; };
	const others = [];
	const seen = (one) => one.checkVisibility({ opacityProperty: true, visibilityProperty: true });
	for (const one of dock.querySelectorAll("svg, [data-subagents-summary], [data-composer-field]"))
		if (!line?.contains(one) && seen(one)) others.push(box(one.tagName + (one.dataset?.subagentsSummary ?? ""), one));
	const texts = document.createTreeWalker(dock, NodeFilter.SHOW_TEXT);
	while (texts.nextNode()) {
		const { parentElement } = texts.currentNode;
		if (line?.contains(parentElement) || !seen(parentElement) || texts.currentNode.data.trim() === "") continue;
		const range = document.createRange();
		range.selectNodeContents(texts.currentNode);
		others.push(box(texts.currentNode.data, range));
	}
	const drawn = line !== null && line.getClientRects().length > 0;
	const list = [...document.querySelectorAll("[data-coding-session] [data-transcript-activity]")].at(-1);
	return {
		line: drawn ? box(line.textContent, line) : null,
		others: others.filter(({ left, right, top, bottom }) => right > left && bottom > top),
		wide: document.documentElement.scrollWidth > innerWidth,
		end: list?.getBoundingClientRect().bottom ?? 0,
	};
})()`;

const cross = (a: Box, b: Box) =>
	a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

async function walk(viewport: Viewport, studio: boolean, signal: AbortSignal) {
	const page = await openPage(
		{
			plugins: [at("../"), ...(studio ? [at("../../studio/")] : []), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	const { browser, server } = page;
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context);
		return closing;
	};
	signal.addEventListener("abort", () => void close());
	const by = { kind: "person", person: page.as.person } as const;
	const widths = viewport.phone ? [320, 390, 420] : [800, 1280];
	/** Looks at each width, and answers at which the line is there. */
	const look = async (name: string): Promise<number[]> => {
		const there: number[] = [];
		for (const width of widths) {
			await browser.size({ ...viewport, width });
			await browser.wait(`innerWidth === ${width}`);
			let [seen, last] = [await browser.evaluate<Seen>(SEE), ""];
			for (let tries = 0; tries < 20 && JSON.stringify(seen) !== last; tries++) {
				last = JSON.stringify(seen);
				await new Promise((resolve) => setTimeout(resolve, 100));
				seen = await browser.evaluate<Seen>(SEE);
			}
			const where = `${name}, ${studio ? "Studio, " : ""}${width}px`;
			if (process.env.LIMITS_SHOTS !== undefined)
				for (const scheme of ["dark", "light"] as const) {
					await browser.colorScheme(scheme);
					await new Promise((resolve) => setTimeout(resolve, 200));
					const file = `${name}-${studio ? "studio-" : ""}${width}-${scheme}.png`.replaceAll(" ", "-");
					await browser.screenshot(join(process.env.LIMITS_SHOTS, file));
				}
			assert.equal(seen.wide, false, where);
			if (seen.line === null) continue;
			there.push(width);
			for (const other of seen.others)
				assert.ok(
					!cross(seen.line, other),
					`${where}: over ${JSON.stringify(other)}: ${JSON.stringify(seen.line)}`,
				);
			assert.ok(seen.end <= seen.line.top + 1, `${where}: clear of the chat's last row`);
		}
		return there;
	};
	try {
		const { alone, beside, project } = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const made = async (name: string, steps: readonly string[], workspace: WorkspaceId) => {
				const script = [...steps.map((code) => callAnswer("codemode", { code })), "Done."];
				const provider = await testModelProvider(server, { workspace: pi, by: page.as, name, script }, ctx);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const input = { model };
				return (await makeWorkspace(things, SessionWorkspace, { workspace, name, input, by }, ctx)).workspace;
			};
			const { workspace: project } = await makeWorkspace(
				things,
				Project,
				{ workspace: pi, name: "Shop", input: { folder: "/tmp" }, by },
				ctx,
			);
			return {
				project,
				alone: await made("Prices", [TESTS], project),
				beside: await made("Audit", [SPAWN, TESTS], project),
			};
		}, context);
		const store = await thingsStore(server.host, context);
		// Studio has a phone's chat end in one calm row, without the line, until its keyboard sign is pressed.
		const small = studio && viewport.phone;
		const write = async (text: string) => {
			if (small) await browser.click("[data-studio-write]");
			await browser.type("[data-coding-session] [data-message]", text);
		};
		const open = async (session: WorkspaceId) => {
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await browser.wait(`document.querySelector("[data-coding-session] [data-message]") !== null`);
			await write("Do it.");
			await browser.wait(`document.querySelector("[data-composer-send]:not([data-disabled], :disabled)") !== null`);
			await browser.click("[data-coding-session] [data-composer-send]");
			await browser.wait(`document.querySelector("[data-transcript-working]") !== null`);
			// Three minutes later, for the page alone.
			await browser.evaluate("(() => { const now = Date.now; Date.now = () => now() + 190_000; })()");
		};
		const words = `document.querySelector("[data-limits-long]")?.textContent === "Runs tests, 3 min"`;
		await open(alone);
		await browser.wait(words);
		assert.deepEqual(await look("alone"), small ? [] : widths, "it has room alone");
		if (small) {
			await browser.click("[data-studio-write]");
			await browser.wait(`document.querySelector("[data-limits-long]").getClientRects().length > 0`);
		}
		// Suggested replies draw the row in to its end, to stand beside it.
		const drawnIn = (inset: string) =>
			browser.evaluate(
				`document.querySelector("[data-main-foot] > [data-composer]").previousElementSibling.style.insetInlineStart = "${inset}"`,
			);
		if (!small) {
			await drawnIn("auto");
			await browser.wait(`document.querySelector("[data-limits-long]").getClientRects().length === 0`);
			await drawnIn("");
			await browser.wait(`document.querySelector("[data-limits-long]").getClientRects().length > 0`);
		}
		await open(beside);
		await browser.wait(`document.querySelector("[data-subagents-summary]")?.textContent.includes("1 running")`);
		await browser.wait(words);
		const there = await look("subagents");
		assert.ok(!there.includes(320), "no room beside the bar on a small phone");
		if (!viewport.phone) assert.deepEqual(there, widths, "beside the bar where there is room");
		const party = { kind: "agent", session: ids.session(beside) } as const;
		await store.elevate({ workspace: project, party, until: NO_TIME, by }, context);
		await browser.wait(`document.querySelector("[data-coding-elevated]") !== null`);
		await browser.wait(`document.querySelector('[data-coding-here-glyph="lock"]') !== null`);
		await look("private");
		await person(server, { name: "Kim Alexandrowitsch", in: [beside] }, context);
		await browser.wait(`document.querySelector("[data-coding-here-part]") !== null`);
		await look("access");
		await write("Prices in euro, please.");
		await browser.click("[data-coding-session] [data-composer-send]");
		await browser.wait(`document.body.textContent.includes("Prices in euro, please.")`);
		await look("queued");
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
}

const timeout = process.env.LIMITS_SHOTS === undefined ? 45_000 : 110_000;

describe("the line of a long command", { concurrency: 2, skip: BROWSER_SKIP }, () => {
	for (const viewport of [PHONE, DESKTOP])
		for (const studio of [false, true])
			it(
				`is never over anything, on a ${viewport.phone ? "phone" : "desktop"}${studio ? " with Studio" : ""}`,
				{ timeout },
				(t) => walk(viewport, studio, t.signal),
			);
});
