// What this plugin declares again of Assistants' says what theirs says.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { BARISTA } from "../barista.ts";
import { CoffeeApp } from "../contract.ts";

/** The code of a file, without its comments and its imports. */
const codeOf = async (path: string) =>
	(await readFile(new URL(path, import.meta.url), "utf8"))
		.replace(/^\/\/.*$/gm, "")
		.replace(/^import .*$/gm, "")
		.trim();

it("names Assistants' contracts as they do", async () => {
	assert.equal(await codeOf("../assistants.ts"), await codeOf("../../assistants/contract.server.ts"));
	assert.equal(await codeOf("../ask.ts"), await codeOf("../../assistants/ask.ts"));
});

it("keeps the barista to the Coffee app", () => {
	assert.deepEqual(BARISTA.apps, [CoffeeApp]);
});
