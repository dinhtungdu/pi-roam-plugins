// The helpers this plugin has in common with others are one text, so a fix in one is made in all.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";

it("asks a cheap model and reads the talk by the same files as packages/replies", async () => {
	for (const file of ["cheap.ts", "turns.ts"]) {
		const [ours, theirs] = await Promise.all(
			["../", "../../replies/"].map((folder) => readFile(new URL(folder + file, import.meta.url), "utf8")),
		);
		assert.equal(ours, theirs, file);
	}
});

it("knows Pi's Detail level by the same file as packages/studio, which holds it to Pi's", async () => {
	const [ours, theirs] = await Promise.all(
		["../", "../../studio/"].map((folder) => readFile(new URL(`${folder}detail.ts`, import.meta.url), "utf8")),
	);
	assert.equal(ours, theirs);
});
