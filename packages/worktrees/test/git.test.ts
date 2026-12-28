// The git part on real repositories in a scratch folder: making, landing, conflicts, clearing away.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { promisify } from "node:util";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Repositories, topmost } from "../git.ts";
import { homeOf, placeIn, placeOf } from "../layout.ts";
import { newName } from "../names.ts";
import { told } from "../told.ts";

let top = "";
let root = "";
let repos: Repositories;
const git = async (cwd: string, ...args: string[]) =>
	(
		await promisify(execFile)("git", ["-C", cwd, "-c", "user.name=Ann", "-c", "user.email=ann@example.com", ...args])
	).stdout.trim();
const at = (name: string) => `${homeOf(root)}/${name}`;
const commit = async (folder: string, file: string, text: string) => {
	await writeFile(join(folder, file), text);
	await git(folder, "add", file);
	await git(folder, "commit", "-qm", `Change ${file}`);
};
const share = async () => {
	await git(top, "clone", "-q", "--bare", root, "shared.git");
	await git(root, "remote", "add", "origin", join(top, "shared.git"));
	await git(root, "fetch", "-q", "origin");
};

beforeEach(async () => {
	top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-")));
	root = join(top, "shop");
	await mkdir(join(root, "node_modules/left"), { recursive: true });
	await git(root, "init", "-q", "-b", "main");
	await git(root, "config", "user.name", "Ann");
	await git(root, "config", "user.email", "ann@example.com");
	await writeFile(join(root, "node_modules/left/index.js"), "one");
	await writeFile(join(root, ".env"), "KEY=1");
	await writeFile(join(root, "debug.log"), "noise");
	await writeFile(join(root, ".gitignore"), "node_modules/\n.env\n*.log\n");
	await mkdir(join(root, "src"));
	await commit(root, "src/cart.ts", "1\n2\n3\n");
	await git(root, "add", ".");
	await git(root, "commit", "-qm", "The shop");
	repos = new Repositories(new NodeExecutionEnv({ cwd: root }));
});
afterEach(() => rm(top, { recursive: true, force: true }));

describe("making a worktree", () => {
	it("finds the main folder from below it, and says when a folder is in a worktree or in no repository", async () => {
		assert.deepEqual(await repos.find(join(root, "src"), context), { root, below: "src", linked: false });
		await repos.make(root, at("a"), "pi/a", context);
		assert.deepEqual(await repos.find(join(at("a"), "src"), context), { root, below: "src", linked: true });
		assert.equal(await repos.find(top, context), undefined);
	});

	for (const spare of [false, true])
		it(`has the dependencies and .env, on its own branch, ${spare ? "from the spare" : "without a spare"}`, async () => {
			if (spare) await repos.prepare(root, context);
			await repos.make(root, at("a"), "pi/a", context);
			assert.equal(await readFile(join(at("a"), "node_modules/left/index.js"), "utf8"), "one");
			assert.equal(await readFile(join(at("a"), ".env"), "utf8"), "KEY=1");
			assert.equal(existsSync(join(at("a"), "debug.log")), false);
			assert.equal(await git(at("a"), "branch", "--show-current"), "pi/a");
			assert.equal(await git(at("a"), "status", "--porcelain"), "");
			// Its own: a change there changes nothing in the main folder, whose git doesn't see the worktree either.
			await writeFile(join(at("a"), "node_modules/left/index.js"), "two");
			assert.equal(await readFile(join(root, "node_modules/left/index.js"), "utf8"), "one");
			assert.equal(await git(root, "status", "--porcelain"), "");
			assert.equal(existsSync(at(".spare")), false);
		});

	it("brings an old spare up to date: new commits, other dependencies, an ignored file gone", async () => {
		await repos.prepare(root, context);
		await commit(root, "src/new.ts", "new\n");
		await writeFile(join(root, "node_modules/.package-lock.json"), "{}");
		await writeFile(join(root, "node_modules/left/index.js"), "newer");
		await rm(join(root, ".env"));
		await repos.make(root, at("a"), "pi/a", context);
		assert.equal(await readFile(join(at("a"), "src/new.ts"), "utf8"), "new\n");
		assert.equal(await readFile(join(at("a"), "node_modules/left/index.js"), "utf8"), "newer");
		assert.equal(existsSync(join(at("a"), ".env")), false);
	});

	it("goes on without a spare that is broken", async () => {
		await repos.prepare(root, context);
		await rm(join(at(".spare"), ".git"));
		await repos.make(root, at("a"), "pi/a", context);
		assert.equal(await git(at("a"), "branch", "--show-current"), "pi/a");
	});

	it("leaves another tool's worktrees, logs and what is inside a listed folder out", () => {
		assert.deepEqual(
			topmost(["dist/", "dist/tmp/", ".DS_Store", "a/.DS_Store", "x.log", ".claude/worktrees/", ".env", ""]),
			["dist", ".env"],
		);
	});
});

describe("putting work on the main branch", () => {
	it("counts what is there, and moves the main folder on without a remote", async () => {
		await repos.make(root, at("a"), "pi/a", context);
		await commit(at("a"), "src/pay.ts", "pay\n");
		await writeFile(join(at("a"), "note.txt"), "x");
		assert.deepEqual(await repos.standing(at("a"), "main", context), { dirty: 1, ahead: 1, behind: 0 });
		await rm(join(at("a"), "note.txt"));
		assert.deepEqual(await repos.land(root, at("a"), "main", context), {
			kind: "landed",
			commits: 1,
			pushed: false,
			local: true,
		});
		assert.equal(await readFile(join(root, "src/pay.ts"), "utf8"), "pay\n");
		assert.deepEqual(await repos.standing(at("a"), "main", context), { dirty: 0, ahead: 0, behind: 0 });
	});

	it("lands two worktrees of one repository one after the other, both pushed, in a straight line", async () => {
		await share();
		for (const name of ["a", "b"]) {
			await repos.make(root, at(name), `pi/${name}`, context);
			await commit(at(name), `src/${name}.ts`, name);
		}
		for (const name of ["a", "b"]) {
			const landed = await repos.land(root, at(name), "main", context);
			assert.deepEqual(landed, { kind: "landed", commits: 1, pushed: true, local: true });
		}
		assert.equal(await git(root, "rev-parse", "main"), await git(root, "rev-parse", "origin/main"));
		assert.equal(await git(root, "log", "--merges", "--oneline"), "");
		assert.equal(existsSync(join(root, "src/a.ts")) && existsSync(join(root, "src/b.ts")), true);
	});

	it("changes nothing at a conflict and names the files; lands once it is resolved", async () => {
		await share();
		for (const name of ["a", "b"]) {
			await repos.make(root, at(name), `pi/${name}`, context);
			await commit(at(name), "src/cart.ts", `1\n${name}\n3\n`);
		}
		await repos.land(root, at("a"), "main", context);
		const before = await git(at("b"), "rev-parse", "HEAD");
		assert.deepEqual(await repos.land(root, at("b"), "main", context), {
			kind: "conflict",
			files: ["src/cart.ts"],
		});
		assert.equal(await git(at("b"), "rev-parse", "HEAD"), before);
		assert.equal(await git(at("b"), "status", "--porcelain"), "");
		assert.equal(await git(root, "show", "origin/main:src/cart.ts"), "1\na\n3");
		// As the agent would.
		await git(at("b"), "rebase", "-q", "origin/main").catch(() => "");
		await writeFile(join(at("b"), "src/cart.ts"), "1\na and b\n3\n");
		await git(at("b"), "add", ".");
		await git(at("b"), "-c", "core.editor=true", "rebase", "--continue");
		assert.equal((await repos.land(root, at("b"), "main", context)).kind, "landed");
		assert.equal(await readFile(join(root, "src/cart.ts"), "utf8"), "1\na and b\n3\n");
	});

	it("has nothing left to land once the same files are on the base in other commits", async () => {
		await share();
		await repos.make(root, at("a"), "pi/a", context);
		await commit(at("a"), "src/cart.ts", "1\ntwo\n3\n");
		await commit(at("a"), "src/cart.ts", "1\nthree\n3\n");
		await commit(root, "src/cart.ts", "1\nthree\n3\n");
		assert.deepEqual(await repos.standing(at("a"), "main", context), { dirty: 0, ahead: 0, behind: 0 });
		await commit(root, "src/b.ts", "b");
		assert.deepEqual(await repos.standing(at("a"), "main", context), { dirty: 0, ahead: 0, behind: 1 });
		await commit(at("a"), "src/c.ts", "c");
		assert.deepEqual(await repos.standing(at("a"), "main", context), { dirty: 0, ahead: 3, behind: 2 });
	});

	it("pushes, and leaves someone's unsaved work in the main folder alone", async () => {
		await share();
		await repos.make(root, at("a"), "pi/a", context);
		await commit(at("a"), "src/cart.ts", "1\nnew\n3\n");
		await writeFile(join(root, "src/cart.ts"), "mine, not committed\n");
		assert.deepEqual(await repos.land(root, at("a"), "main", context), {
			kind: "landed",
			commits: 1,
			pushed: true,
			local: false,
		});
		assert.equal(await readFile(join(root, "src/cart.ts"), "utf8"), "mine, not committed\n");
		assert.equal(await git(root, "show", "origin/main:src/cart.ts"), "1\nnew\n3");
	});

	it("says git's own words when the push is refused, and forces nothing", async () => {
		await share();
		await writeFile(join(top, "shared.git/hooks/pre-receive"), "#!/bin/sh\necho 'main is protected' >&2\nexit 1\n", {
			mode: 0o755,
		});
		await repos.make(root, at("a"), "pi/a", context);
		await commit(at("a"), "src/pay.ts", "pay\n");
		const main = await git(root, "rev-parse", "main");
		await assert.rejects(repos.land(root, at("a"), "main", context), /protected/);
		assert.equal(await git(root, "rev-parse", "main"), main);
	});
});

describe("clearing away", () => {
	it("removes the folder and the branch, and puts it back when asked", async () => {
		await repos.make(root, at("a"), "pi/a", context);
		await repos.remove(root, at("a"), "pi/a", context);
		assert.equal(existsSync(at("a")), false);
		assert.equal(await git(root, "branch", "--list", "pi/*"), "");
		await repos.restore(root, at("a"), "pi/a", context);
		assert.equal(await readFile(join(at("a"), "node_modules/left/index.js"), "utf8"), "one");
		await repos.prepare(root, context);
		await repos.spend(root, context);
		await repos.empty(root, context);
		assert.equal((await git(root, "worktree", "list")).split("\n").length, 2);
		assert.equal(existsSync(at(".spare")), false);
	});
});

describe("taking along what isn't committed", () => {
	const status = () => git(root, "status", "--porcelain");
	beforeEach(() => repos.make(root, at("a"), "pi/a", context));

	it("moves the files named, changed, new, deleted, staged and binary, and no others", async () => {
		await commit(root, "old.ts", "old\n");
		await commit(root, "theirs.ts", "1\n");
		await repos.make(root, at("b"), "pi/b", context);
		await writeFile(join(root, "src/cart.ts"), "1\n2\nmine\n");
		await git(root, "add", "src/cart.ts");
		await mkdir(join(root, "new dir"));
		await writeFile(join(root, "new dir/é.bin"), Buffer.from([0, 255, 13, 10, 0]));
		await rm(join(root, "old.ts"));
		await writeFile(join(root, "theirs.ts"), "2\n");
		const { files, away } = await repos.take(
			root,
			join(root, "src"),
			at("b"),
			["cart.ts", join(root, "new dir"), "../old.ts"],
			context,
		);
		assert.deepEqual([[...files].sort(), away], [["new dir/é.bin", "old.ts", "src/cart.ts"], true]);
		assert.equal(await status(), "M theirs.ts");
		assert.equal(existsSync(join(root, "new dir")), false);
		assert.equal(await readFile(join(at("b"), "src/cart.ts"), "utf8"), "1\n2\nmine\n");
		assert.deepEqual([...(await readFile(join(at("b"), "new dir/é.bin")))], [0, 255, 13, 10, 0]);
		assert.equal(existsSync(join(at("b"), "old.ts")), false);
		assert.deepEqual(await repos.changed(root, context), ["theirs.ts"]);
		assert.equal(
			(await readdir(homeOf(root))).some((name) => name.startsWith(".taking")),
			false,
		);
	});

	it("changes nothing on either side when a file doesn't fit, isn't there or isn't changed", async () => {
		await writeFile(join(root, "src/cart.ts"), "main\n");
		await writeFile(join(root, "note.ts"), "note\n");
		await commit(at("a"), "src/cart.ts", "copy\n");
		const before = await status();
		const take = (...files: string[]) => repos.take(root, root, at("a"), files, context);
		await assert.rejects(take("note.ts", "src/cart.ts"), /cart/);
		await assert.rejects(take("note.ts", "nowhere.ts"), /nowhere/);
		await assert.rejects(take(".gitignore"), /Nothing is changed/);
		assert.equal(await status(), before);
		assert.equal(await git(at("a"), "status", "--porcelain"), "");
		assert.equal(await readFile(join(root, "src/cart.ts"), "utf8"), "main\n");
	});
});

it("brings the project's folder up to origin, but never over what is only here", async () => {
	await share();
	const other = join(top, "other");
	await git(top, "clone", "-q", join(top, "shared.git"), other);
	const newest = async (text: string) => {
		await commit(other, "src/tea.ts", text);
		await git(other, "push", "-q");
		return git(other, "rev-parse", "HEAD");
	};
	const head = () => git(root, "rev-parse", "HEAD");
	await writeFile(join(root, "note.txt"), "mine alone");
	const first = await newest("1");
	assert.equal(await repos.freshen(root, context), true);
	assert.equal(await head(), first);
	await newest("2");
	await writeFile(join(root, "src/cart.ts"), "mine");
	assert.equal(await repos.freshen(root, context), false);
	assert.equal(await head(), first);
	assert.equal(await readFile(join(root, "src/cart.ts"), "utf8"), "mine");
	await commit(root, "src/cart.ts", "mine");
	const mine = await head();
	assert.equal(await repos.freshen(root, context), false);
	assert.equal(await head(), mine);
	await git(root, "remote", "set-url", "origin", join(top, "nowhere"));
	assert.equal(await repos.freshen(root, context), false);
});

it("names a worktree by two words not taken, and tells the agent where it is", () => {
	const name = newName(new Set());
	assert.match(name, /^[a-z]+-[a-z]+$/);
	assert.notEqual(newName(new Set([name])), name);
	assert.match(
		told(`/w/.worktrees/shop/${name}/src`, true) ?? "",
		new RegExp(`worktree of /w/shop, on the branch pi/${name}`),
	);
	for (const root of ["/w/shop", "/shop"]) {
		const { path, branch } = placeOf(root, name);
		assert.deepEqual(placeIn(`${path}/src`), { root, branch });
	}
	assert.equal(told("/w/shop", true), undefined);
	assert.equal(told("/w/.worktrees/shop/.spare", true), undefined);
});
