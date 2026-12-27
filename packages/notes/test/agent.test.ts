// What an agent gets: it puts a note in its session by the tool, and is told of it from then on, though never of its words.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
let t: TestServer;
let h: TestHarness;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

it("puts a note in its session and is told of it", async () => {
	const machine = await until(
		(await t.host.get(OneThing, { kind: ThisDevice.name }, context)).thing,
		(thing) => thing !== "",
		within("This device", context),
	);
	const code = (note: string) =>
		`return await tools.tung__notes__note__make({ name: "Café", machine: "${machine}", vault: "/v", note: "${note}" });`;
	const call = (note: string) =>
		fauxAssistantMessage([fauxToolCall("codemode", { code: code(note) })], { stopReason: "toolUse" });
	h.respond([call("../secret.md"), call("Café.md"), fauxAssistantMessage([fauxText("Done.")])]);
	assert.equal((await h.ask("Add my café note.", context)).status, "done");
	assert.doesNotMatch(h.results()[0]!.text, /"thing"/, "no way out of the vault");
	assert.match(h.results()[1]!.text, /"thing"/);
	h.respond([fauxAssistantMessage([fauxText("Yes.")])]);
	await h.ask("Do you know it?", context);
	assert.match(h.sections().get("vault_notes") ?? "", /path="\/v\/Café\.md"/);
});
