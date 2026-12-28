// What a real model draws when it is only asked, on the sign-in of whoever runs it: skipped unless VISUALS_REAL=1, as it uses
// their plan. VISUALS_MODEL names another model, VISUALS_SHOTS keeps screenshots.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, withTicks } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, ids } from "@earendil-works/pi-roam/v1/testing";
import { createParser } from "@openuidev/lang-core";
import { make } from "../../claude-agent/test/pi.ts";
import { library } from "../openui/own.ts";
import { shop } from "./shown-world.ts";

const ASKED = [
	"Split a restaurant bill for me: I want to set the total, the tip and how many people.",
	"Show me how to tie a bowline, step by step, with drawings.",
	"SQLite or Postgres for a small app with one user?",
	"Ask me what you need to know to plan my weekend in Da Nang.",
];

it(
	"is drawn whole by a model that is only asked",
	{ skip: BROWSER_SKIP || process.env.VISUALS_REAL !== "1", timeout: 280_000 },
	async ({ signal }) => {
		const w = await shop(DESKTOP, () => ["-"], signal, ["claude-agent"]);
		const parser = createParser(library.toJSONSchema(), library.root);
		const wrong: unknown[] = [];
		try {
			const provider = await make(w.server, w.opened.as);
			await w.server.host.root(async (ctx) => {
				const agent = withTicks(await w.agent(ctx), "configure");
				const model = ids.model(process.env.VISUALS_MODEL ?? "claude-opus-5-6");
				await agent?.setModel({ model: { provider: provider as never, model, thinking: "low" } }, ctx);
			}, context);
			await w.show();
			for (const [nth, text] of ASKED.entries()) {
				await w.say(text);
				await new Promise((next) => setTimeout(next, 1_500));
				const answer: string = JSON.parse(await w.answer()).answers[0].text;
				console.log(`\n> ${text}\n${answer}`);
				const blocks = [...answer.matchAll(/```openui-lang\n([\s\S]*?)\n```/g)];
				if (blocks.length === 0) wrong.push([text, "nothing drawn"]);
				for (const [, code = ""] of blocks) {
					const { root, meta } = parser.parse(code);
					if (root === null || meta.errors.length > 0 || meta.unresolved.length > 0) wrong.push([text, meta]);
				}
				await w.shot(`drawn-${nth}`);
			}
			assert.deepEqual(wrong, []);
			assert.deepEqual(w.browser.errors, []);
		} finally {
			await w.close();
		}
	},
);
