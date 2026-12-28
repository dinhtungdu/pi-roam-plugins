// The test of `taken.test.ts`, once it is said which browser and which folder of models it takes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rename, rm } from "node:fs/promises";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { AWAY, NO_VOICE, RECORDINGS } from "./speech.ts";

const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const says = (text: string) =>
	`document.querySelector("[data-composer-field]").textContent.includes(${JSON.stringify(text)})`;
const USE = '[data-tung-dictation="use"]';

it(
	"keeps what was said while the model was taken away",
	{ skip: BROWSER_SKIP || NO_VOICE, timeout: 45_000 },
	async (t) => {
		const page = await openPage(
			{
				plugins: [fileURLToPath(new URL("../", import.meta.url)), TEST_MODEL_PROVIDER],
				leaveOut: ["onboarding"],
				as: owner,
				viewport: PHONE,
			},
			context,
		);
		let closed: Promise<unknown> | undefined;
		const close = () => {
			closed ??= page.close(context).then(async () => {
				// Its server knows this folder alone: no other uses it.
				execFileSync("/bin/sh", ["-c", 'pkill -9 -f "$0" || true', AWAY]);
				for (const folder of [RECORDINGS, AWAY]) await rm(folder, { recursive: true, force: true });
			});
			return closed;
		};
		t.signal.addEventListener("abort", () => void close());
		const { browser, server } = page;
		try {
			const session = await server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				const pi = await things.pi({}, ctx);
				const provider = await testModelProvider(
					server,
					{ workspace: pi, by: page.as, script: ["Fine."] },
					context,
				);
				const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
				const by = { kind: "person", person: page.as.person } as const;
				return (await makeWorkspace(things, SessionWorkspace, { workspace: pi, name: "One", input, by }, ctx))
					.workspace;
			}, context);
			await page.open(`/at/w/${session}?app=${CodingApp}`);
			await browser.wait(there("[data-tung-dictate]"));
			await browser.click("[data-tung-dictate]");
			await browser.wait(there("[data-tung-dictating=recording]"));
			await new Promise((done) => setTimeout(done, 5000));
			await rename(AWAY, `${AWAY}-gone`);
			await browser.click(USE);
			await browser.wait(says("Cohere Transcribe isn't installed where Pi runs."));
			assert.equal(await browser.evaluate(says("Your recording is saved.")), true);
			if (process.env.DICTATION_SHOTS) await browser.screenshot(`${process.env.DICTATION_SHOTS}/phone-taken.png`);
			await rename(`${AWAY}-gone`, AWAY);
			await browser.click(USE);
			await browser.wait(says("button in the settings"));
		} finally {
			await close();
		}
	},
);
