// Every icon Pi and our plugins draw has its thin one (`thin.mjs`). Reads files alone.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import { iconsUsed } from "./icons-used.ts";

/** Google has none by this name any more, so it stays as Pi has it. */
const NONE: readonly string[] = [];

it("has a thin one of every icon that is used", async () => {
	const { used, start } = await iconsUsed();
	const sheet = await readFile(new URL("../thin.module.css", import.meta.url), "utf8");
	assert.ok(used.size > 80, `${used.size} icons`);
	assert.deepEqual(
		[...used]
			.filter(([name, drawing]) => !NONE.includes(name) && !sheet.includes(`[d^="${start(drawing)}"] {`))
			.map(([name]) => name),
		[],
		"run thin.mjs again",
	);
});
