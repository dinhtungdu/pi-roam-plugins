// The coordinator's chat on a phone, spoken to and answered by a suggested reply: Studio's row at its foot with Dictation and
// Replies in it, Pi's own server, and Dictation's stand-in for a microphone and for what hears. Skipped without
// PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; COORDINATOR_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
// Before Pi's test kit, which looks once for what hears.
import { says } from "../../dictation/test/ears.ts";

const { BROWSER_SKIP, openPage, owner, PHONE, TEST_MODEL_PROVIDER } = await import(
	"@earendil-works/pi-roam/v1/testing"
);
const { MIC, PRETEND, SEND } = await import("../../dictation/test/pretended.ts");
const { coordinatorAnswering, pluginCopy, saidIn, worldOf } = await import("./world.ts");

it("takes a spoken message and a suggested reply on a phone", { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
	const plugin = await pluginCopy();
	const beside = ["studio", "dictation", "replies"].map((name) =>
		fileURLToPath(new URL(`../../${name}/`, import.meta.url)),
	);
	const page = await openPage(
		{
			plugins: [plugin, ...beside, TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport: PHONE,
			colorScheme: "light",
		},
		context,
	);
	const b = page.browser;
	const shot = async (name: string) => {
		if (process.env.COORDINATOR_SHOTS === undefined) return;
		await new Promise((done) => setTimeout(done, 700));
		await b.screenshot(join(process.env.COORDINATOR_SHOTS, `phone-${name}.png`));
	};
	try {
		const world = await worldOf(page.server);
		// The model answers by how many answers a request holds: Replies' own holds none, and so gets the first.
		const replies = JSON.stringify({ key: null, replies: ["Ask Dalat Farm too", "Wait until Monday"] });
		const at = await coordinatorAnswering(world, [replies, "Nordröster is asked as well.", "Dalat Farm is asked."], {
			name: "186 Coffee",
		});
		await b.call("Page.addScriptToEvaluateOnNewDocument", { source: `const EARS = true;${PRETEND}` });
		await page.open(`/at/w/${at.place}`);
		for (const words of ["What do beans cost?", "Ask Nordröster as well."]) {
			await says(words);
			await b.wait(`document.querySelector('${MIC}')?.checkVisibility() === true`);
			await b.click(MIC);
			await b.wait(`document.querySelector('[data-tung-dictating="recording"]') !== null`);
			await new Promise((done) => setTimeout(done, 1500));
			await b.click(SEND);
			await saidIn(world, at.session, (text) => text.includes(words), "the spoken words");
		}
		await saidIn(world, at.session, (text) => text.includes("Nordröster is asked"), "its answer");
		const pill = `[...document.querySelectorAll("[data-tung-replies] button")].find((each) => each.textContent.includes("Ask Dalat Farm too") && each.checkVisibility())`;
		await b.wait(`${pill} !== undefined`);
		await shot("40-replies");
		await b.evaluate(`${pill}.click()`);
		const said = await saidIn(world, at.session, (text) => text.includes("Dalat Farm is asked."), "the reply sent");
		assert.match(said, /name="[^"]+"\/>Ask Dalat Farm too/);
		assert.deepEqual(b.errors, []);
	} finally {
		await page.close(context);
		await rm(plugin, { recursive: true, force: true });
	}
});
