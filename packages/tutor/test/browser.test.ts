// The whole way in a browser: set up the tutor, add a topic, begin, and read the tutor's first question. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; TUTOR_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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
import { TutorApp } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// Our other plugin on the same Pi: it adds to every chat.
const REPLIES = fileURLToPath(new URL("../../replies/", import.meta.url));

const TILE = ':is([data-app-tile="tile"], [data-app-tile="tung.tutor.home-tile"])';

/** A page expression: the button reading `text`, clicked. */
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("button")].find((b) => (b.textContent.trim() || b.ariaLabel) === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;

/** Lets the transcript's words finish fading in, for the screenshots. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 1_200));

it("is opened from Home, set up, and holds a lesson", { skip: BROWSER_SKIP }, async () => {
	const page = await openPage(
		{
			plugins: [ROOT, REPLIES, TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
		},
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.TUTOR_SHOTS !== undefined) await browser.screenshot(join(process.env.TUTOR_SHOTS, `${name}.png`));
	};
	try {
		// A Pi in use has a model provider: without one, Home asks for it over its tiles.
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		await testModelProvider(server, { workspace: pi, by: page.as, script: ["Hello."] }, context);

		// The way in, on a phone and on a desktop: the tile on Home (Pi's tour off, which would take its place).
		for (const viewport of [PHONE, DESKTOP]) {
			await browser.size(viewport);
			await page.open("/");
			await browser.settled(TILE);
			await pause();
			await browser.click(TILE);
			await browser.wait(`document.body.textContent.includes("Set up Tutor")`);
		}
		await browser.wait(press("Set up Tutor"));
		await browser.wait(press("New topic"));
		await browser.wait(`document.querySelector('input[aria-label="What do you want to learn?"]') !== null`);
		await browser.type('input[aria-label="What do you want to learn?"]', "Quantum physics");
		await shot("new-topic");
		await browser.wait(press("Create topic"));
		await browser.wait(`[...document.querySelectorAll("button")].some((one) => one.textContent === "Begin")`);
		const [, space, topic] =
			/\/w\/(?:[^/]+\/)*([^/?]+)\/t\/([^/?]+)/.exec(await browser.evaluate<string>("location.pathname")) ?? [];
		assert.ok(space !== undefined && topic !== undefined, "the topic's own page");

		const workspace = space as WorkspaceId;
		const code = `
			const topic = ${JSON.stringify(topic as ThingId)};
			const T = "tung__tutor__topic__";
			await tools[T + "plan"]({ topic, skills: ["Wave function", "Superposition", "Measurement", "Uncertainty", "Entanglement", "Spin"] });
			const answer = { skill: "Wave function", purpose: "diagnostic", tests: 3, question: "What does the wave function tell you?", answer: "Its square gives probabilities.", grade: "correct", help: "none", why: "Named the Born rule unprompted." };
			await tools[T + "record"]({ topic, answer });
			await tools[T + "record"]({ topic, answer: { ...answer, skill: "Superposition", tests: 2 } });
			await tools[T + "record"]({ topic, answer: { ...answer, skill: "Spin", grade: "wrong" } });
			await tools[T + "place"]({ topic });
		`;
		// The test model answers by how many answers a request holds: Replies' own request always gets the first, so the
		// JSON at its end is what it suggests.
		const question = "Why can't you know position and momentum at once?";
		const script = [
			`${question} {"key": null, "replies": ["Because they clash"]}`,
			callAnswer("codemode", { code }),
			"And energy and time?",
		];
		const provider = await testModelProvider(server, { workspace, by: page.as, script }, context);
		await server.host.root(async (ctx) => {
			const defaults = {
				model: { provider, model: ids.model("faux-1"), thinking: "off" },
				location: null,
				shared: true,
				opensWith: null,
			} as const;
			await makeThing(
				await ctx.get(Things, {}),
				SessionDefaultsKind,
				{
					workspace,
					name: "Session defaults",
					input: { defaults },
					by: { kind: "person", person: page.as.person },
				},
				ctx,
			);
		}, context);

		await browser.wait(press("Begin"));
		const asked = `document.querySelector("[data-tutor-lesson]")?.textContent.includes("Why can't you know position") === true`;
		await browser.wait(asked);
		const lesson = await browser.evaluate<string>(
			`document.querySelector("[data-tutor-lesson]").dataset.tutorLesson`,
		);
		const app = () => browser.evaluate<string | null>(`new URLSearchParams(location.search).get("app")`);
		assert.equal(await app(), TutorApp, "the lesson stays in Tutor");
		const seen = await browser.evaluate<string>("document.body.innerText");
		assert.ok(seen.includes("Let's study Quantum physics."));
		assert.ok(!seen.includes(topic), "no id in the chat");

		// Replies suggests nothing of an answer to a tutor's question, here or where Coding shows the lesson.
		const suggested = `document.querySelector("[data-tung-replies]")`;
		const lessonAt = await browser.evaluate<string>("location.pathname + location.search");
		const inCoding = /\/w\/([^/?]+)/.exec(lessonAt)?.[1];
		await page.open(`/w/${inCoding}/${workspace}/${lesson}?app=${CodingApp}`);
		await browser.wait(`document.body.textContent.includes("Why can't you know position")`);
		await pause();
		assert.equal(await browser.evaluate(`${suggested} === null`), true);
		await page.open(lessonAt);
		await browser.wait(asked);

		// Answering in it, and a reload, keep the lesson.
		await browser.type("[data-tutor-lesson] [contenteditable], [data-tutor-lesson] textarea", "They don't commute.");
		await browser.enter();
		await browser.wait(
			`document.querySelector("[data-tutor-lesson]")?.textContent.includes("They don't commute.") === true`,
		);
		await browser.wait(`document.querySelectorAll("aside [data-tutor-skill]").length === 6`);
		await pause();
		await shot("lesson");
		await browser.reload();
		await browser.wait(asked);

		// Back to the topics, the topic's page, Continue.
		await browser.click("[data-tutor-back]");
		await browser.wait(`document.querySelector("[data-tutor-topic] svg") !== null`);
		await browser.wait(`document.querySelector("[data-tutor-ring]")?.ariaLabel === "21% of the way to the target"`);
		await shot("topics");
		// Anywhere on the row is the press, its end too.
		const row = await browser.box("[data-tutor-topic]");
		const at = { x: row.x + row.width - 20, y: row.y + row.height / 2, button: "left", clickCount: 1 };
		for (const type of ["mousePressed", "mouseReleased"])
			await browser.call("Input.dispatchMouseEvent", { type, ...at });
		await browser.wait(`document.querySelector("[data-tutor-skill]") !== null`);
		await shot("topic");
		await browser.size(PHONE);
		await shot("topic-phone");
		await browser.wait(press("Continue"));
		await browser.wait(asked);
		await pause();
		await shot("lesson-phone");
		// Home as it is once a model provider is there: the tile leads to the topics.
		for (const viewport of [DESKTOP, PHONE]) {
			await browser.size(viewport);
			await page.open("/");
			await browser.click(TILE);
			await browser.wait(`document.querySelector("[data-tutor-topic]") !== null`);
			await page.open("/");
			await browser.settled(TILE);
			await pause();
			await shot(viewport === PHONE ? "home-phone" : "home");
		}
		await browser.click(TILE);
		await browser.click("[data-tutor-topic]");
		await browser.wait(press("Continue"));
		await browser.wait(asked);
		await browser.wait(press("Skills"));
		await browser.wait(`document.querySelectorAll("[data-tutor-skill]").length === 6`);
		await pause();
		await shot("skills-phone");

		// Coding lists other sessions, but neither the tutor's workspace nor its lessons.
		await server.host.root(async (ctx) => {
			const by = { kind: "person", person: page.as.person } as const;
			const things = await ctx.get(Things, {});
			await makeWorkspace(things, SessionWorkspace, { workspace: pi, name: "Errands", input: {}, by }, ctx);
		}, context);
		for (const viewport of [DESKTOP, PHONE]) {
			await browser.size(viewport);
			await page.open(`/?app=${CodingApp}`);
			if (viewport === PHONE) {
				await browser.click("[data-coding-rail-open]");
				await browser.settled("[data-coding-drawer]");
			}
			const rail = `document.querySelector("[data-coding-rail-scroll]").innerText`;
			await browser.wait(`${rail}.includes("Errands")`);
			await pause();
			const listed = await browser.evaluate<string>(rail);
			assert.ok(!/Tutor|Quantum/.test(listed), listed);
			await shot(viewport === PHONE ? "coding-phone" : "coding");
		}
		await browser.size(DESKTOP);
		// A link to the session itself opens in Tutor as well.
		await page.open(`/w/${pi}/${workspace}/${lesson}`);
		await browser.wait(asked);
		assert.equal(await browser.evaluate(`document.querySelector("[data-coding-sidebar]") === null`), true);
		await pause();
		await shot("lesson-by-link");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});

it("is reached and used among our other plugins", { skip: BROWSER_SKIP }, async () => {
	const others = ["studio", "replies", "titles"].map((name) =>
		fileURLToPath(new URL(`../../${name}/`, import.meta.url)),
	);
	const page = await openPage(
		{
			plugins: [ROOT, ...others, TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "light",
			allowWarnings: "the other plugins' own",
		},
		context,
	);
	const { browser, server } = page;
	const shot = async (name: string) => {
		if (process.env.TUTOR_SHOTS !== undefined) await browser.screenshot(join(process.env.TUTOR_SHOTS, `${name}.png`));
	};
	const item = `[data-studio-app="${TutorApp}"]`;
	try {
		const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const provider = await testModelProvider(
			server,
			{ workspace: pi, by: page.as, script: ["What does it print?"] },
			context,
		);
		// The app by its name at the top of the page.
		await page.open("/");
		await browser.click(item);
		await browser.wait(press("Set up Tutor"));
		await browser.wait(press("New topic"));
		await browser.type('input[aria-label="What do you want to learn?"]', "My shell");
		await browser.wait(press("Create topic"));
		await browser.wait(`[...document.querySelectorAll("button")].some((one) => one.textContent === "Begin")`);
		const workspace = /\/w\/(?:[^/]+\/)*([^/?]+)\/t\//.exec(await browser.evaluate<string>("location.pathname"))?.[1];
		await server.host.root(async (ctx) => {
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const input = { defaults: { model, location: null, shared: true, opensWith: null } };
			const by = { kind: "person", person: page.as.person } as const;
			const place = { workspace: workspace as WorkspaceId, name: "Session defaults", input, by };
			await makeThing(await ctx.get(Things, {}), SessionDefaultsKind, place, ctx);
		}, context);
		await browser.wait(press("Begin"));
		const asked = `document.querySelector("[data-tutor-lesson]")?.textContent.includes("What does it print?") === true`;
		await browser.wait(asked);
		await pause();
		await shot("studio-lesson");

		// On a phone the apps are at its foot.
		await browser.size(PHONE);
		await page.open("/");
		await browser.click(item);
		// Back where it was left, the lesson; from its bar to the topics, and into it again (no skills were planned: Begin).
		await browser.wait(asked);
		await browser.click("[data-tutor-back]");
		await browser.click("[data-tutor-topic]");
		await browser.wait(press("Begin"));
		await browser.wait(asked);
		await browser.wait(`document.querySelector('[data-studio-chat="rest"]') !== null`);
		await browser.click("[data-studio-write]");
		await browser.type("[data-tutor-lesson] [contenteditable], [data-tutor-lesson] textarea", "child and parent");
		await browser.wait(`document.querySelector("[data-tutor-lesson]").textContent.includes("child and parent")`);
		const field = await browser.box("[data-tutor-lesson] [data-composer]");
		assert.ok(field.y + field.height <= PHONE.height, "the message field is on the screen");
		await pause();
		await shot("studio-lesson-phone");
		assert.deepEqual(browser.errors, []);
	} finally {
		await page.close(context);
	}
});
