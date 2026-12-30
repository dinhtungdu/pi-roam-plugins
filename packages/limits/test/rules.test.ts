import assert from "node:assert/strict";
import { it } from "node:test";
import { aboutOf, runningIn } from "../long.ts";
import { marked, processesIn, strays, treeOf } from "../processes.ts";
import { ended, verdictOn } from "../rules.ts";

it("gives a command without a limit one, and refuses one that is too long", () => {
	assert.deepEqual(verdictOn(undefined), { kind: "runs", seconds: 600 });
	assert.deepEqual(verdictOn(3600), { kind: "runs", seconds: 3600 });
	const refused = verdictOn(3601);
	assert.match(refused.kind === "refused" ? refused.why : "", /60 minutes here at most.*background/);
	assert.match(ended(300, 1), /limit of 5 minutes.*1 process was left/);
});

const SINCE = "Fri Dec 25 18:49:40 2026";
const list = (...rows: readonly (readonly [number, number, number, string, string?])[]) =>
	processesIn(
		rows.map(([pid, up, group, args, since = SINCE]) => `${pid} ${up} ${group} ${since} ${args}`).join("\n"),
	);
const pids = (all: readonly { pid: number }[]) => all.map(({ pid }) => pid).sort((a, b) => a - b);

it("finds all a command started, also what leads a group of its own", () => {
	const shell = `/bin/bash -c ${marked("cd x\nnode --test", "limit:a")}`;
	const all = list(
		[10, 1, 10, "pi"],
		[20, 10, 20, shell],
		[21, 20, 20, "node --test"],
		[22, 21, 22, "chrome"],
		[23, 22, 22, "chrome --type=gpu"],
		[30, 10, 30, "/bin/bash -c other\n# limit:b"],
		[31, 30, 30, "node other"],
	);
	assert.deepEqual(pids(treeOf(all, "limit:a")), [20, 21, 22, 23]);
	// Its shell and its test are gone: the browser is known from before, and what that started since with it.
	const later = list([22, 1, 22, "chrome"], [24, 1, 22, "chrome --type=tab"], [31, 30, 30, "node other"]);
	assert.deepEqual(pids(treeOf(later, "limit:a", treeOf(all, "limit:a"))), [22, 24]);
});

it("takes a number given to another process since for that other one", () => {
	const known = list([20, 10, 10, "sleep 9"]);
	assert.deepEqual(treeOf(list([20, 1, 10, "mail", "Fri Dec 25 18:59:40 2026"]), "limit:a", known), []);
});

it("tells a test's browser that is left behind from one that was meant to stay", () => {
	const left = list(
		[22, 1, 22, "chrome --headless=new"],
		[23, 1, 23, "chrome --headless=new"],
		[24, 1, 24, "node server"],
	);
	const starters = new Map([
		[22, "node --test"],
		[23, "/bin/bash -c chrome --headless=new &"],
		[24, "node --test"],
	]);
	assert.deepEqual(pids(strays(left, starters)), [22]);
	assert.deepEqual(strays(list([22, 21, 22, "chrome --headless=new"]), starters), []);
});

it("says what a command is about, and since when, as the page has it", () => {
	const abouts = [
		"cd x; npm test",
		"npm run build",
		"npm install",
		"npx tsc -p .",
		"find / -name x",
		"sleep 60",
		"node a.mjs",
	];
	assert.deepEqual(abouts.map(aboutOf), ["tests", "builds", "installs", "checks", "searches", "waits", "command"]);
	const said = {
		role: "assistant",
		timestamp: 1_000,
		durationMs: 500,
		content: [{ type: "toolCall", id: "a", arguments: { command: "npm test" } }],
	};
	const view = (live: object) => ({ entries: [{ model: [said] }], docs: { "pi.live": live } });
	const own = view({ tools: [{ callId: "a", name: "bash", status: "running" }] });
	assert.deepEqual(runningIn(own, new Map(), 9_000), { call: "a", about: "tests", since: 1_500 });
	// The second call of a script: nothing says when it began but the page itself.
	const seen = new Map<string, number>();
	const second = view({
		tools: [{ callId: "a", name: "codemode", status: "running" }],
		nestedTools: [
			{ callId: "a/1", name: "bash", status: "done" },
			{ callId: "a/2", name: "bash", status: "running", arguments: { command: "npm install" } },
		],
	});
	assert.deepEqual(runningIn(second, seen, 9_000), { call: "a/2", about: "installs", since: 9_000 });
	assert.equal(runningIn(second, seen, 20_000)?.since, 9_000);
	assert.equal(runningIn(null, seen, 1), undefined);
});
