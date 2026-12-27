// The text that puts a file or folder in Context, read back.

import assert from "node:assert/strict";
import { it } from "node:test";
import { sourceIn, sourceName, sourceText } from "../sources.ts";

it("reads a file and a folder back from their instructions, also once people changed what follows", () => {
	const file = { kind: "file", path: "/Users/ann/My notes/Café.md" } as const;
	const folder = { kind: "folder", path: "C:\\notes\\reports" } as const;
	assert.deepEqual(sourceIn(sourceText(file)), file);
	assert.deepEqual(sourceIn(sourceText(folder)), folder);
	assert.deepEqual(sourceIn(`${sourceText(file).split("\n")[0]}\nOnly read it.`), file);
	assert.equal(sourceName(file.path), "Café.md");
	assert.equal(sourceName(folder.path), "reports");
});

it("takes other instructions for what they are", () => {
	assert.equal(sourceIn("Answer in German."), undefined);
	assert.equal(sourceIn(""), undefined);
});
