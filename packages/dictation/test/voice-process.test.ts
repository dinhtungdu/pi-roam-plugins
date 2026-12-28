// Voice mode's speech server as a process (`voice/process.ts`), against a stand-in of it (`fake-pi-speech.mjs`).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { installed, OwnProcess, type OwnProgress } from "../voice/process.ts";

let folder: string;
let file: string;
let own: OwnProcess | undefined;
before(async () => {
	folder = await mkdtemp(join(tmpdir(), "dictation-own-"));
	file = join(folder, "pi-speech");
	const script = readFileSync(join(import.meta.dirname, "fake-pi-speech.mjs"), "utf8");
	await writeFile(file, `#!${process.execPath}\n${script}`);
	await chmod(file, 0o755);
});
afterEach(async () => {
	await own?.close();
	own = undefined;
});
after(() => rm(folder, { recursive: true, force: true }));

/** Waits until `check` holds (at most 10 s). */
async function poll(check: () => boolean, what: string): Promise<void> {
	const end = Date.now() + 10_000;
	while (!check()) {
		if (Date.now() > end) throw new Error(`timed out: ${what}`);
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
}

/** The process ids of the servers started with data in `at`, and whether one still runs. */
const pids = (at: string) =>
	readFileSync(join(at, "models", "pids"), "utf8")
		.trim()
		.split("\n")
		.map(Number);
const runs = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

/** A keeper of the stand-in with data in `name`, and what it told. */
function keeper(name: string, server = file, others?: string) {
	const at = join(folder, name);
	const said: OwnProgress[] = [];
	const lines: string[] = [];
	own = new OwnProcess({
		file: server,
		folder: at,
		...(others === undefined ? {} : { others }),
		onProgress: (progress) => said.push(progress),
		log: (line) => lines.push(line),
		firstRetryMs: 50,
	});
	return { own, at, said, lines, phase: () => said.at(-1)?.phase };
}

describe("the plugin's own speech server", () => {
	it("starts, downloads its models once, and leaves nothing running", async () => {
		process.env.SECRET_OF_THE_PI = "x";
		const k = keeper("first");
		assert.equal(k.own.address, undefined);
		k.own.want(true);
		await poll(() => k.phase() === "ready", "ready");
		delete process.env.SECRET_OF_THE_PI;
		const phases = k.said.map((progress) => progress.phase).filter((phase, n, all) => phase !== all[n - 1]);
		assert.deepEqual(phases, ["starting", "downloading", "ready"]);
		assert.ok(k.said.some((progress) => progress.done > 0 && progress.total === 300));
		const { url, token } = k.own.address!;
		assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
		assert.equal((await fetch(`${url}/voices`)).status, 401, "the token is needed on this machine too");
		assert.equal((await fetch(`${url}/voices`, { headers: { Authorization: `Bearer ${token}` } })).status, 200);
		k.own.want(false);
		await poll(() => k.phase() === "off", "off");
		assert.equal(k.own.address, undefined);
		assert.deepEqual(pids(k.at).filter(runs), []);
		// Again: the models are there.
		k.said.length = 0;
		k.own.want(true);
		await poll(() => k.phase() === "ready", "ready again");
		assert.ok(!k.said.some((progress) => progress.phase === "downloading"));
		assert.notEqual(k.own.address!.token, token, "a token for each start");
	});

	it("is started again after it died", async () => {
		const k = keeper("dies");
		k.own.want(true);
		await poll(() => k.phase() === "ready", "ready");
		const { url, token } = k.own.address!;
		await fetch(`${url}/die`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
		await poll(() => k.said.some((progress) => progress.phase === "failed"), "failed");
		await poll(() => k.phase() === "ready", "ready again");
		assert.equal(pids(k.at).length, 2);
		assert.equal(pids(k.at).filter(runs).length, 1);
	});

	it("says why a download failed, and tries again when asked", async () => {
		const k = keeper("fails");
		await mkdir(join(k.at, "models"), { recursive: true });
		await writeFile(join(k.at, "models", "fail"), "no space left");
		k.own.want(true);
		await poll(() => k.phase() === "failed", "failed");
		assert.equal(k.said.at(-1)!.problem, "no space left");
		await rm(join(k.at, "models", "fail"));
		k.own.retry();
		await poll(() => k.phase() === "ready", "ready");
		assert.equal(pids(k.at).length, 1, "the same server");
	});

	it("says it when it isn't built, or doesn't run", async () => {
		const none = keeper("none", join(folder, "nowhere"));
		none.own.want(true);
		await poll(() => none.phase() === "failed", "failed");
		assert.match(none.said.at(-1)!.problem!, /isn't built: run speech\/build\.sh/);
		await none.own.close();
		const broken = join(folder, "broken");
		await writeFile(broken, "not a program");
		const k = keeper("broken-data", broken);
		k.own.want(true);
		await poll(() => k.phase() === "failed", "failed");
		assert.ok(k.said.at(-1)!.problem);
	});

	it("stops while it starts", async () => {
		const k = keeper("hasty");
		k.own.want(true);
		k.own.want(false);
		await k.own.close();
		assert.equal(k.phase(), "off");
		if (existsSync(join(k.at, "models", "pids"))) assert.deepEqual(pids(k.at).filter(runs), []);
	});

	it("takes the models another plugin has already, and downloads none", async () => {
		const others = join(folder, "others");
		await mkdir(others);
		await writeFile(join(others, "model"), "");
		const k = keeper("borrows", file, others);
		k.own.want(true);
		await poll(() => k.phase() === "ready", "ready");
		assert.ok(!k.said.some((progress) => progress.phase === "downloading"));
		assert.ok(existsSync(join(others, "model")), "they stay there too");
	});

	it("runs a copy by its content, the older ones removed", async () => {
		const bin = join(folder, "copies");
		const one = join(folder, "one");
		await writeFile(one, "1");
		const first = await installed(one, bin);
		assert.equal(await installed(one, bin), first);
		await writeFile(one, "2");
		const second = await installed(one, bin);
		assert.notEqual(second, first);
		assert.deepEqual(await readdir(bin), [second.slice(bin.length + 1)]);
	});
});
