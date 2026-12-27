// What this plugin declares again of others' says what theirs says.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";

/** The code of a file, without its comments, its imports and whose name maker it uses. */
const codeOf = async (path: string) =>
	(await readFile(new URL(path, import.meta.url), "utf8"))
		.replace(/^\/\/.*$/gm, "")
		.replace(/^import .*$/gm, "")
		.replace(/notifyPlugin|plugin\("tung\.notify"\)/g, "OWNER")
		.trim();

it("names the others' contracts as they do", async () => {
	assert.equal(await codeOf("../own-face.ts"), await codeOf("../../studio/own-face.ts"));
	assert.equal(await codeOf("../doing.ts"), await codeOf("../../studio/doing.ts"));
	assert.equal(await codeOf("../speaks-to.ts"), await codeOf("../../notify/speaks-to.ts"));
});
