// What is decided without a disk or a session.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Goal, Result } from "../contract.ts";
import { afterFailure, commandsIn, endOf, failureOf, gistOf, standingOf, suggested, tells } from "../rules.ts";

const result = (command: string, state: Result["state"], output = "", exit = state === "passed" ? 0 : 1): Result => ({
	command,
	state,
	exit,
	output,
	took: 1,
});

describe("the commands a project suggests", () => {
	it("takes the scripts that check, with the package manager its lock file names", () => {
		const packageJson = JSON.stringify({
			scripts: { test: "node --test", dev: "vite", check: "tsc", lint: "biome" },
		});
		assert.deepEqual(suggested({ packageJson, locks: [] }), ["npm run check", "npm run lint", "npm test"]);
		assert.deepEqual(suggested({ packageJson, locks: ["pnpm-lock.yaml"] }), [
			"pnpm run check",
			"pnpm run lint",
			"pnpm test",
		]);
		assert.deepEqual(suggested({ packageJson, locks: ["bun.lock"] }).at(-1), "bun run test");
	});
	it("takes a Makefile's targets, and nothing from a broken file or npm's own placeholder", () => {
		assert.deepEqual(suggested({ makefile: "CC = gcc\nlint := no\ntest: build\n\tgo test\n", locks: [] }), [
			"make test",
		]);
		assert.deepEqual(suggested({ packageJson: "{", locks: [] }), []);
		const placeholder = JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } });
		assert.deepEqual(suggested({ packageJson: placeholder, locks: [] }), []);
	});
	it("reads what a person wrote, one a line", () => {
		assert.deepEqual(commandsIn(" npm test \n\nnpm run check\nnpm test"), ["npm test", "npm run check"]);
	});
});

it("says a result counts for the files and the commands it was of, and no others", () => {
	const run = { tree: "a", results: [result("x", "passed")], at: 1 };
	assert.equal(standingOf([], run, "a"), "none");
	assert.equal(standingOf(["x"], null, "a"), "unknown");
	assert.equal(standingOf(["x"], run, "a"), "passed");
	assert.equal(standingOf(["x"], run, "b"), "stale");
	assert.equal(standingOf(["x", "y"], run, "a"), "stale");
	assert.equal(standingOf(["x"], { ...run, tree: "" }, ""), "stale");
	assert.equal(standingOf(["x"], { ...run, results: [result("x", "failed")] }, "a"), "failed");
});

it("keeps the end of an output, without colours and lines written over", () => {
	assert.equal(endOf("\u001b[31mred\u001b[0m\r\n10%\r100%\n"), "red\n100%");
	const long = endOf(Array.from({ length: 5_000 }, (_, at) => `line ${at}`).join("\n"));
	assert.ok(long.length <= 6_010 && long.startsWith("…\nline ") && long.endsWith("line 4999"));
});

describe("a failure", () => {
	const failed = (output: string) => failureOf([result("a", "passed", "fine"), result("npm test", "failed", output)]);
	it("is the same whatever it took, where it was written and in which order", () => {
		assert.equal(
			failed("✖ total (12.5ms)\n✖ tax (3ms)\nduration_ms 1223.4\n2026-01-02T10:11:12.3Z"),
			failed("✖ tax (8ms)\n✖ total (1.2 s)\nduration_ms 99\n2026-01-02T10:12:59.1Z"),
		);
		assert.equal(failed("ENOENT /tmp/shop-x1/a"), failed("ENOENT /tmp/shop-9z/a"));
	});
	it("is another when something else is wrong", () => {
		assert.notEqual(failed("expected 3, got 2"), failed("expected 3, got 4"));
		assert.notEqual(failed("2 errors"), failed("1 errors"));
	});
});

describe("a goal", () => {
	const goal: Goal = { text: "", rounds: 5, round: 1, over: "", why: null, failures: [], by: null };
	const after = (of: Goal, ...failures: string[]) => failures.reduce(afterFailure, of);
	it("goes on while it fails, and is over after its last round", () => {
		assert.deepEqual([after(goal, "a").over, after(goal, "a").round], ["", 2]);
		assert.equal(after(goal, "a", "b", "c", "d").over, "");
		assert.equal(after(goal, "a", "b", "c", "d", "e").over, "rounds");
		assert.equal(after({ ...goal, rounds: 1 }, "a").over, "rounds");
	});
	it("gives up when one failure came back twice, also with others in between", () => {
		assert.equal(after(goal, "a", "a").over, "");
		assert.equal(after(goal, "a", "a", "a").over, "same");
		assert.equal(after(goal, "a", "b", "a", "a").over, "same");
	});
});

describe("what is shown of an output at first", () => {
	const passed = Array.from({ length: 30 }, (_, n) => `✔ handles error ${n} (0.3ms)`);
	it("is all of a short one", () => {
		assert.equal(gistOf("expected 3, got 2"), "expected 3, got 2");
	});
	it("begins where it says what failed, without the steps to it", () => {
		const steps = Array.from({ length: 9 }, (_, n) => `    at step${n} (cart.ts:${n}:1)`);
		const gist = gistOf([...passed, "", "✖ adds tax", "  2 !== 3", ...steps, "ℹ fail 1"].join("\n"));
		assert.equal(
			gist.slice(gist.indexOf("✖")),
			"✖ adds tax\n  2 !== 3\n    at step0 (cart.ts:0:1)\n    at step1 (cart.ts:1:1)\n    …\nℹ fail 1",
		);
	});
	it("has the file over its first problem, and no more than a phone shows", () => {
		const problems = Array.from({ length: 40 }, (_, n) => `  ${n}:1  error  'x' is not used`);
		const gist = gistOf(["> eslint .", "", "src/cart.ts", ...problems].join("\n")).split("\n");
		assert.deepEqual([gist[0], gist[1], gist.length], ["src/cart.ts", problems[0], 12]);
		assert.ok(gistOf(`Error: ${"x".repeat(9_000)}`).length <= 1_001);
	});
	it("is the end of one that names no failure", () => {
		assert.ok(gistOf([...passed, "0 errors", "done"].join("\n")).endsWith("0 errors\ndone"));
	});
});

it("knows what was read under a step that went well and tells a person something at a glance", () => {
	for (const text of ['1 rows\n{"name":"North side"}', "POST /api/beds → 500", "It ended with 0.\nTODO: 1 added."])
		assert.equal(tells(text), true, text);
	for (const text of [
		"GET / (page) → 200\nGET https://fonts.example.com/css → kept from it: outside of this run\nlog: kept",
		"a\n".repeat(9),
	])
		assert.equal(tells(text), false, text);
});
