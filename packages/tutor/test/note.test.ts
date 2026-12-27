// A topic kept in the learner's own notes: the tutor writes the note with the real `markup` command in a notes folder of
// the test's, the learner answers in the file, and the topic goes on from it, all in the background. Skipped as browser.test.ts, and without
// `markup`.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

// Read as the plugin loads: a test doesn't wait as long as a person thinks.
process.env.TUTOR_NOTE_LOOK_MS = "300";
process.env.TUTOR_NOTE_QUIET_MS = "1500";
process.env.TUTOR_NOTE_PAUSE_MS = "1500";

import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { TutorApp } from "../contract.ts";
import { TutorSessions } from "../sessions.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const REPLIES = fileURLToPath(new URL("../../replies/", import.meta.url));
const MARKUP = join(homedir(), ".local/bin/markup");

const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;

const FIRST = "Your payment API calls a slow email service. What breaks first?";
const NEXT = "The queue is full. Now what?";

/** Waits until `done`; the test's own timeout ends it. */
async function until(done: () => Promise<boolean>): Promise<void> {
	while (!(await done())) await new Promise((resolve) => setTimeout(resolve, 200));
}

function hasMarkup(): boolean {
	try {
		execFileSync(MARKUP, ["--help"], { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}

it(
	"keeps a topic in the learner's notes and goes on from an answer written there",
	{
		skip: BROWSER_SKIP || (!hasMarkup() && "no markup command"),
	},
	async () => {
		const vault = await realpath(await mkdtemp(join(tmpdir(), "tutor-notes-")));
		await mkdir(join(vault, ".markup"));
		const file = join(vault, "System design.md");
		const page = await openPage(
			{
				plugins: [ROOT, REPLIES, TEST_MODEL_PROVIDER],
				leaveOut: ["onboarding"],
				as: owner,
				viewport: PHONE,
				colorScheme: "dark",
			},
			context,
		);
		const { browser, server } = page;
		const shot = async (name: string) => {
			await new Promise((resolve) => setTimeout(resolve, 1_200));
			if (process.env.TUTOR_SHOTS !== undefined)
				await browser.screenshot(join(process.env.TUTOR_SHOTS, `${name}.png`));
		};
		try {
			await page.open(`/?app=${TutorApp}`);
			await browser.wait(press("Set up Tutor"));
			await browser.wait(press("New topic"));
			await browser.type('input[aria-label="What do you want to learn?"]', "System design");
			await browser.wait(press("Create topic"));
			await browser.wait(says("Begin"));
			const [, space, topic] =
				/\/w\/(?:[^/]+\/)*([^/?]+)\/t\/([^/?]+)/.exec(await browser.evaluate<string>("location.pathname")) ?? [];
			const workspace = space as WorkspaceId;

			// The tutor's part, scripted: what a model does with the instructions it gets.
			const head = `const topic = ${JSON.stringify(topic)}; const T = "tung__tutor__topic__"; const file = ${JSON.stringify(file)};
			const markup = async (args, text) => {
				const command = ${JSON.stringify(`"${MARKUP}" `)} + args + ${JSON.stringify(` --vault "${vault}"`)} + (text === undefined ? "" : " --text - <<'EOF'\\n" + text + "\\nEOF");
				const { exitCode, output } = await tools.bash({ command });
				if (exitCode !== 0) throw new Error(command + output);
			};`;
			const body = `Goal: design things that don't fall over.\n\n## Slow work\nPut it in a queue, answer first.\n\n> [!question] ${FIRST}\n`;
			// The lesson's agent and the note's keeper ask the same model, which answers by how far each session is.
			const both = `${head}
			const read = await tools[T + "read"]({ topic });
			if (read.standing.stage === "new") {
				await tools[T + "plan"]({ topic, skills: ["Queues", "Caches"] });
				const answer = { skill: "Queues", purpose: "diagnostic", tests: 2, question: "Q", answer: "Put it in a queue", grade: "correct", help: "none", why: "W" };
				for (let i = 0; i < 3; i++) await tools[T + "record"]({ topic, answer });
				await tools[T + "place"]({ topic });
			} else {
				await markup('create "Wrong one"', ${JSON.stringify(body)});
				await tools[T + "ask"]({ topic, note: file.replace("System design", "Wrong one"), question: "" });
				await markup('create "System design"', ${JSON.stringify(body)});
				await tools[T + "ask"]({ topic, note: file, question: ${JSON.stringify(FIRST)} });
			}`;
			const goOn = `${head}
			await tools[T + "record"]({ topic, answer: { skill: "Queues", purpose: "practice", tests: 4, question: ${JSON.stringify(FIRST)}, answer: "The API waits", grade: "correct", help: "none", why: "Saw the coupling." } });
			await markup(${JSON.stringify(`edit "System design" --find '${FIRST}' --replace '${NEXT}'`)});
			await tools[T + "ask"]({ topic, note: file, question: ${JSON.stringify(NEXT)} });`;
			const script = [
				callAnswer("codemode", { code: both }),
				"What is a queue for?",
				callAnswer("codemode", { code: goOn }),
				"Done.",
			];
			const provider = await testModelProvider(server, { workspace, by: page.as, script }, context);
			await server.host.root(async (ctx) => {
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const input = { defaults: { model, location: null, shared: true, opensWith: null } };
				const by = { kind: "person", person: page.as.person } as const;
				await makeThing(
					await ctx.get(Things, {}),
					SessionDefaultsKind,
					{ workspace, name: "Session defaults", input, by },
					ctx,
				);
			}, context);

			// A lesson, and nothing else pressed: the note comes by itself once the learner pauses, and the chat stays a lesson.
			await browser.wait(press("Begin"));
			await browser.wait(says("What is a queue for?"));
			const lesson = await browser.evaluate<string>("location.pathname + location.search");
			await browser.click("[data-tutor-name] a");
			await browser.wait(`document.querySelector('[data-tutor-note="kept"]') !== null`);
			await browser.wait(says("In your notes: System design"));
			await shot("note-topic");
			const made = await readFile(file, "utf8");
			assert.ok(made.includes(FIRST) && made.includes("## Slow work"), made);
			await page.open(lesson);
			await browser.wait(says("What is a queue for?"));
			await shot("note-lesson");
			const chat = await browser.evaluate<string>("document.body.innerText");
			assert.ok(!/note/i.test(chat), `the chat is only the lesson: ${chat}`);
			await browser.click("[data-tutor-name] a");

			// Away from Pi: the learner writes under the question, in two goes.
			await writeFile(file, `${made.trimEnd()}\n\nThe API waits for the email`);
			await new Promise((resolve) => setTimeout(resolve, 900));
			assert.equal(await browser.evaluate(says(FIRST)), false, "still writing");
			await writeFile(file, `${made.trimEnd()}\n\nThe API waits for the email, so every checkout is slow.\n`);
			await browser.wait(says(FIRST)); // graded, among the latest answers
			await until(async () => (await readFile(file, "utf8")).includes(NEXT));
			await browser.wait(`document.querySelector('[data-tutor-note="kept"]') !== null`);
			assert.ok((await readFile(file, "utf8")).includes("every checkout is slow"), "the learner's words stay");
			await shot("note-answered");

			assert.deepEqual(await readdir(join(vault, ".agents/learning")), ["System design.json"]);

			// The learning record is beside the notes, and neither the answer nor the keeper's own grading starts it again.
			const answers = async () =>
				JSON.parse(await readFile(join(vault, ".agents/learning/System design.json"), "utf8")).answers as {
					why: string;
				}[];
			assert.deepEqual(
				(await answers()).map(({ why }) => why),
				["W", "W", "W", "Saw the coupling."],
			);
			await new Promise((resolve) => setTimeout(resolve, 4_000));
			assert.equal((await answers()).length, 4);
			assert.equal(await browser.evaluate(`document.querySelector("[data-tutor-note]").dataset.tutorNote`), "kept");

			// The learner waits for no answer of the keeper's: it isn't told in their name. The lesson is.
			const told = await server.host.root(async (ctx) => {
				const made = await (await ctx.get(TutorSessions, {})).made.all.page({}, 10, ctx);
				return Promise.all(
					made.items.map(async ({ session }) => {
						const { answers } = await (await ctx.get(SessionControl, { session })).answer({ entries: 60 }, ctx);
						return [...new Set(answers.map(({ author }) => author?.kind))].join();
					}),
				);
			}, context);
			assert.deepEqual(told.sort(), ["person", "plugin"]);

			// Continue starts a lesson that knows of the answer, not the one from before it.
			await browser.wait(press("Continue"));
			await browser.wait(
				`location.pathname + location.search !== ${JSON.stringify(lesson)} && document.querySelector("[data-tutor-lesson]") !== null`,
			);
			assert.deepEqual(browser.errors, []);
		} finally {
			await page.close(context);
			await rm(vault, { recursive: true, force: true });
		}
	},
);
