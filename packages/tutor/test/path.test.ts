// A topic's page in a browser, on a phone and a desktop: the way through its skills, open where the learner is, and a new
// lesson from there. TUTOR_SHOTS=<folder> keeps screenshots. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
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
import { TopicKind, TutorApp, TutorSpace } from "../contract.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SKILLS = ["Processes", "Pipes", "File descriptors", "Signals", "Virtual memory", "Threads", "Sockets"];
const step = (name: string) => `document.querySelector('[data-tutor-skill="${name}"]')`;
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;

/** What the first lesson records: two skills learned, one begun and got wrong last. */
const learned = (topic: string) => `
	const T = "tung__tutor__topic__";
	const topic = ${JSON.stringify(topic)};
	const say = (skill, more) => tools[T + "record"]({ topic, answer: { skill, purpose: "diagnostic", tests: 3, question: "What does ls | wc print?", answer: "Three numbers", grade: "correct", help: "none", why: "It counted the lines.", ...more } });
	await tools[T + "plan"]({ topic, skills: ${JSON.stringify(SKILLS)} });
	await say("Processes");
	await say("Pipes");
	await say("Signals", { tests: 1 });
	await tools[T + "place"]({ topic });
	for (let i = 0; i < 2; i++) await say("Processes", { purpose: "practice", tests: 5 });
	await say("Signals", {
		purpose: "practice", tests: 2, grade: "wrong",
		question: "You press Ctrl-C while your shell runs sleep 100. Which processes get the signal?",
		answer: "Only sleep, because it is the one running",
		why: "The whole foreground group got it, the shell as well.",
	});
`;

describe("a topic's page", { concurrency: 2 }, () => {
	for (const [wide, viewport] of [
		["phone", PHONE],
		["desktop", DESKTOP],
	] as const)
		it(`is the way through its skills, on a ${wide}`, { skip: BROWSER_SKIP, timeout: 90_000 }, async () => {
			const page = await openPage(
				{
					plugins: [at("../"), at("../../studio/"), TEST_MODEL_PROVIDER],
					leaveOut: ["onboarding"],
					as: owner,
					viewport,
					colorScheme: "light",
				},
				context,
			);
			const { browser, server } = page;
			const shot = async (name: string) => {
				if (process.env.TUTOR_SHOTS === undefined) return;
				await new Promise((done) => setTimeout(done, 700));
				await browser.screenshot(join(process.env.TUTOR_SHOTS, `path-${wide}-${name}.png`));
			};
			try {
				const topic = await server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const by = { kind: "person", person: page.as.person } as const;
					const pi = await things.pi({}, ctx);
					const space = { workspace: pi, name: "Tutor", input: {}, by };
					const { workspace } = await makeWorkspace(things, TutorSpace, space, ctx);
					const input = { goal: "Write my own shell" };
					const { thing } = await makeThing(
						things,
						TopicKind,
						{ workspace, name: "System Programming", input, by },
						ctx,
					);
					const script = [callAnswer("codemode", { code: learned(thing) }), "What does it print?"];
					const provider = await testModelProvider(server, { workspace, by: page.as, script }, context);
					const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
					const defaults = { model, location: null, shared: true, opensWith: null };
					const place = { workspace, name: "Session defaults", input: { defaults }, by };
					await makeThing(things, SessionDefaultsKind, place, ctx);
					return thing;
				}, context);
				const row = `[data-tutor-topic="${topic}"]`;

				// New: what comes, and Begin, which holds the first lesson.
				await page.open(`/?app=${TutorApp}`);
				await browser.click(row);
				await browser.wait(press("Begin"));
				await browser.wait(
					`document.querySelector("[data-tutor-lesson]")?.textContent.includes("What does it print?")`,
				);
				if (viewport === PHONE) {
					await browser.wait(press("Skills"));
					await browser.wait(`document.querySelectorAll("[data-tutor-skill]").length === ${SKILLS.length}`);
				} else
					await browser.wait(`document.querySelectorAll("aside [data-tutor-skill]").length === ${SKILLS.length}`);
				await shot("beside");

				// Two days on, the reviews are due; the page stands at the skill that is being learned.
				await browser.call("Page.addScriptToEvaluateOnNewDocument", {
					source: "const real = Date.now; Date.now = () => real() + 2 * 86400000;",
				});
				await page.open(`/?app=${TutorApp}`);
				await browser.click(row);
				await browser.wait(`${step("Signals")}?.ariaCurrent === "step"`);
				assert.equal(await browser.evaluate(`document.querySelectorAll('[aria-current="step"]').length`), 1);
				await browser.wait(`${step("Signals")}.textContent.includes("The whole foreground group got it")`);
				await browser.wait(`${step("Signals")}.textContent.includes("Starts with 2 reviews")`);
				for (const name of ["Processes", "Pipes"])
					assert.ok(await browser.evaluate(`${step(name)}.textContent.includes("Review due")`), name);
				await shot("page");
				if (viewport === PHONE)
					assert.equal(
						await browser.evaluate(
							`[...document.querySelectorAll("main button")].find((each) => each.textContent === "Continue").getBoundingClientRect().height`,
						),
						44,
					);

				// The dots stand in the middle of their names' lines, one under the other.
				const off = await browser.evaluate<
					number[]
				>(`[...document.querySelectorAll("[data-tutor-skill]")].map((each) => {
					const middle = (element) => { const { top, bottom } = element.getBoundingClientRect(); return (top + bottom) / 2; };
					const range = document.createRange();
					range.selectNodeContents(each.querySelector('[class*="_name"]'));
					return Math.abs(middle(each.querySelector("svg")) - middle(range));
				})`);
				for (const each of off) assert.ok(each <= 1, `${each} off its name`);

				// A skill unfolds to what was asked of it.
				await browser.click('[data-tutor-skill="Signals"] summary');
				await browser.wait(`${step("Signals")}.querySelector("details").open`);
				assert.equal(
					await browser.evaluate(`${step("Signals")}.querySelector('[class*="_last"]').checkVisibility()`),
					false,
					"said once",
				);
				await shot("unfolded");

				// In a low window it opens at the skill, not at the start.
				await browser.size({ ...viewport, height: 420 });
				await page.open(`/?app=${TutorApp}`);
				await browser.click(row);
				await browser.wait(`(() => {
					const go = [...document.querySelectorAll("main button")].find((each) => each.textContent === "Continue")?.getBoundingClientRect();
					return go !== undefined && go.top > 0 && go.bottom < document.querySelector("main").getBoundingClientRect().bottom;
				})()`);
				await browser.wait(press("Continue"));
				await browser.wait(`document.querySelector("[data-tutor-lesson]") !== null`);
				assert.deepEqual(browser.errors, []);
			} finally {
				await page.close(context);
			}
		});
});
