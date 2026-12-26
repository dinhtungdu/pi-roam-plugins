// What of a checkout's changes is a session's own, in a real repository, and what of it anyone could see.
import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { besides, judgedIn, listOf } from "../brief.ts";
import { mayBeSeen } from "../change.ts";
import { Checkouts } from "../tree.ts";
import { shop } from "./shop.ts";

let folder: Awaited<ReturnType<typeof shop>>;
let git: Checkouts;
beforeEach(async () => {
	folder = await shop();
	git = new Checkouts(new NodeExecutionEnv({ cwd: folder.root }));
});
afterEach(() => folder.gone());
const put = (name: string, text: string) => writeFile(join(folder.root, name), text);

it("counts what was committed here and what isn't yet, not what was changed before or came from others", async () => {
	const { root, git: run } = folder;
	await put("mine before.txt", "left there\n");
	await put("test.sh", "changed before\n");
	const first = await run("rev-parse", "HEAD");
	const base = await git.base(root, context);
	assert.deepEqual([base.head, base.entries.map(({ path }) => path)], [first, ["mine before.txt", "test.sh"]]);
	assert.deepEqual(await git.changed(root, base, context), { files: [], before: first });

	await put("total.txt", "3\n");
	await put("neü.txt", "new\n");
	assert.deepEqual(await git.changed(root, base, context), { files: ["neü.txt", "total.txt"], before: first });
	const patch = await git.patch(root, { files: ["neü.txt", "total.txt"], before: first }, context);
	assert.match(patch, /neü\.txt[\s\S]*\+new[\s\S]*-2\n\+3/);
	assert.doesNotMatch(patch, /changed before/);

	// Others' work comes in by a rebase: it is theirs, and the commit from before is the one under its own.
	await run("add", "total.txt", "neü.txt");
	await run("commit", "-qm", "Mine");
	await run("stash", "-q", "-u");
	await run("checkout", "-q", "-b", "theirs", first);
	await run("-c", "user.name=Bo", "commit", "-q", "--allow-empty", "-m", "nothing");
	const theirs = join(root, "../theirs");
	await run("worktree", "add", "-q", theirs, "-b", "other", first);
	await writeFile(join(theirs, "other.txt"), "theirs\n");
	await run("-C", theirs, "add", ".");
	await run("-C", theirs, "commit", "-qm", "Theirs");
	await run("checkout", "-q", "main");
	await run("rebase", "-q", "other");
	await put("late.txt", "late\n");
	const rebased = await git.changed(root, base, context);
	assert.deepEqual(rebased, { files: ["late.txt", "neü.txt", "total.txt"], before: await run("rev-parse", "other") });
	assert.equal(await run("status", "--porcelain"), "?? late.txt", "the repository is as it was");
});

it("knows a repository without a commit, a file that is gone, and work moved to a copy", async () => {
	const { root, git: run } = folder;
	const base = await git.base(root, context);
	await rm(join(root, "total.txt"));
	assert.deepEqual((await git.changed(root, base, context)).files, ["total.txt"]);
	const copy = join(root, "../copy");
	await run("worktree", "add", "-q", copy, "-b", "copy");
	assert.deepEqual((await git.changed(copy, { ...base, entries: [{ path: "x", as: "1" }] }, context)).files, []);

	const empty = join(root, "../empty");
	await mkdir(empty);
	await run("init", "-q", empty);
	const bare = await git.base(empty, context);
	assert.deepEqual(bare, { top: empty, head: "", entries: [] });
	await writeFile(join(empty, "first.js"), "1\n");
	const change = await git.changed(empty, bare, context);
	assert.deepEqual(change, { files: ["first.js"], before: "" });
	assert.match(await git.patch(empty, change, context), /\+1/);
	assert.deepEqual((await git.changed(empty, null, context)).files, ["first.js"]);
});

it("knows what nobody could see from its name", () => {
	const words = [
		"README.md",
		"docs/a/b.txt",
		"LICENSE",
		"src/__tests__/a.ts",
		"a.test.tsx",
		"pkg/x_test.go",
		"tests/a.py",
	];
	const setup = [".github/workflows/ci.yml", ".gitignore", "package-lock.json", "app/tsconfig.json", "biome.json"];
	assert.equal(mayBeSeen([...words, ...setup]), false);
	for (const one of [
		"src/app.tsx",
		"index.html",
		"cli.js",
		"package.json",
		"latest/page.css",
		"contest.py",
		"db/schema.sql",
	])
		assert.equal(mayBeSeen([...words, one]), true, one);
});

it("reads what the look at a change answered, and keeps what was said and what failed", () => {
	const answer =
		'```json\n{"done": true, "seen": true, "points": [{"text": " It\\ncounts ", "mends": true}, "It adds", {"text": ""}]}\n```';
	assert.deepEqual(judgedIn(answer)?.points, [
		{ text: "It counts", mends: true },
		{ text: "It adds", mends: false },
	]);
	for (const text of ["", "I think so", '{"done": "yes"}', "{nothing}"]) assert.equal(judgedIn(text), undefined, text);
	const old = [
		{ text: "Old", standing: "stale" },
		{ text: "Broken", standing: "failed" },
		{ text: "Both", standing: "proven" },
	] as const;
	assert.deepEqual(listOf(old, false, ["New", "Both"]), ["Broken", "Both", "New"]);
	assert.deepEqual(listOf(old, true, ["New"]), ["Old", "Broken", "Both", "New"]);
	const said = [
		{
			text: "A row with more or fewer values than there are headers raises ParseError in all three",
			standing: "untried",
		},
		{ text: "A date can be set", standing: "untried" },
	] as const;
	assert.deepEqual(
		listOf(said, true, [
			"A row with more or fewer values than there are headers raises a ParseError in all three.",
			"A date can't be set",
			"A date can be set again",
		]),
		[...said.map(({ text }) => text), "A date can't be set", "A date can be set again"],
		"the same in nearly the same words is said once, what turns it around is another",
	);
});

it("hands on what was seen besides the points, and nothing where there is nothing", () => {
	for (const nothing of ["DONE", " Done.\n", "**DONE**"]) assert.equal(besides(nothing), "");
	assert.equal(
		besides("A date typed by hand\nstays beside the new one.\n\nDONE"),
		"A date typed by hand stays beside the new one.",
	);
	assert.equal(besides("word ".repeat(200)).length, 400);
});
