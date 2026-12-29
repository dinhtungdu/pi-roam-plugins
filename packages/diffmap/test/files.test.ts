// How git's diff is split into files.
import assert from "node:assert/strict";
import { it } from "node:test";
import { filesOf } from "../worker.ts";

const DIFF = `diff --git a/src/a.ts b/src/a.ts
index 1..2 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@ function a
 keep
-old
+new
+more
diff --git a/gone.ts b/gone.ts
deleted file mode 100644
--- a/gone.ts
+++ /dev/null
@@ -1 +0,0 @@
-bye
diff --git a/pic.png b/pic.png
Binary files a/pic.png and b/pic.png differ
`;

it("splits a diff into files with their counts and hunks", () => {
	const files = filesOf(DIFF);
	assert.deepEqual(
		files.map(({ path, added, removed }) => [path, added, removed]),
		[
			["src/a.ts", 2, 1],
			["gone.ts", 0, 1],
			["pic.png", 0, 0],
		],
	);
	assert.ok(files[0]?.patch.startsWith("@@ -1,3 +1,3 @@"));
	assert.equal(files[2]?.patch, "");
});
