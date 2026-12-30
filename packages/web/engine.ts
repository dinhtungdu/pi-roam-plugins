// Asks the author's package one question, in a program of its own that ends with its answer (`engine/`). That program has
// an empty environment and Node's permission model around it: it reads the packages and an empty folder, writes there, and
// starts nothing. So his settings file, his keys in the environment, a browser's profile, a signed-in `gh` and every
// other file of this machine are out of its reach, whatever a page or a new version of his tries.
//
// It is no command on a session's machine but a part of this plugin, so it isn't started through one.
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import type { Answer, Ask } from "./engine/question.ts";
import { SERVICES, type ServiceId } from "./services.ts";

/** So many at once; more wait for their turn. */
const AT_ONCE = 4;
const PAGE_SECONDS = 25;
/** No question takes longer: a page made to keep a reader busy ends with its program. */
const LONGEST = 70_000;
const MEMORY_MB = 512;
const MOST_BYTES = 16 * 1024 * 1024;

export type Limits = { readonly longest?: number; readonly pageSeconds?: number };

/** Lets so many through at once: the others wait for their turn, or leave at a Stop. */
export class Gate {
	readonly #most: number;
	#running = 0;
	readonly #waiting: (() => void)[] = [];

	constructor(most: number) {
		this.#most = most;
	}

	async through<T>(signal: AbortSignal | undefined, work: () => Promise<T>): Promise<T> {
		while (this.#running >= this.#most) {
			signal?.throwIfAborted();
			await new Promise<void>((resolve, reject) => {
				const go = () => {
					signal?.removeEventListener("abort", leave);
					resolve();
				};
				const leave = () => {
					this.#waiting.splice(this.#waiting.indexOf(go), 1);
					reject(signal?.reason);
				};
				this.#waiting.push(go);
				signal?.addEventListener("abort", leave, { once: true });
			});
		}
		signal?.throwIfAborted();
		this.#running++;
		try {
			return await work();
		} finally {
			this.#running--;
			this.#waiting.shift()?.();
		}
	}
}

export class Engine {
	readonly #folder: string;
	readonly #limits: Limits;
	#readable: readonly string[] | undefined;
	readonly #gate = new Gate(AT_ONCE);

	/** `folder`: this plugin's own, where its packages are found from. */
	constructor(folder: string, limits: Limits = {}) {
		this.#folder = folder;
		this.#limits = limits;
	}

	ask(ask: Ask, service: ServiceId, key: string | undefined, signal?: AbortSignal): Promise<Answer> {
		return this.#gate.through(signal, () => this.#run(ask, service, key, signal));
	}

	/** The folders the program may read: its own files, and every `node_modules` its packages are in. */
	#reads(): readonly string[] {
		if (this.#readable !== undefined) return this.#readable;
		const found = createRequire(join(this.#folder, "plugin.json")).resolve("pi-web-access/package.json");
		const folders = [realpathSync(join(this.#folder, "engine"))];
		for (let at = realpathSync(dirname(found)); at !== dirname(at); at = dirname(at))
			if (basename(at) === "node_modules") folders.push(at);
		this.#readable = folders;
		return folders;
	}

	async #run(ask: Ask, service: ServiceId, key: string | undefined, signal?: AbortSignal): Promise<Answer> {
		const { engine = "exa", key: needs } = SERVICES[service];
		const own = await realpath(await mkdtemp(join(tmpdir(), "tung-web-")));
		// Only this plugin's tests set it: a file run first, which stands in for the internet.
		const before = process.env.TUNG_WEB_TEST_WORLD;
		const reads = [...this.#reads(), own, ...(before === undefined ? [] : [realpathSync(dirname(before))])];
		const program = spawn(
			process.execPath,
			[
				"--no-warnings",
				`--max-old-space-size=${MEMORY_MB}`,
				"--permission",
				"--allow-net",
				...reads.map((folder) => `--allow-fs-read=${folder}`),
				`--allow-fs-write=${own}`,
				...(before === undefined ? [] : ["--import", before]),
				join(realpathSync(this.#folder), "engine/start.mjs"),
			],
			{ cwd: own, env: {}, stdio: ["pipe", "pipe", "ignore"], windowsHide: true },
		);
		try {
			const answer = await new Promise<Answer>((resolve, reject) => {
				const parts: Buffer[] = [];
				let bytes = 0;
				const end = (why: string) => {
					program.kill("SIGKILL");
					resolve({ kind: "failed", why });
				};
				const late = setTimeout(() => end("took too long"), this.#limits.longest ?? LONGEST);
				const stop = () => {
					program.kill("SIGKILL");
					reject(signal?.reason);
				};
				signal?.addEventListener("abort", stop, { once: true });
				program.stdout.on("data", (part: Buffer) => {
					bytes += part.length;
					if (bytes > MOST_BYTES) end("Response too large");
					else parts.push(part);
				});
				program.on("error", reject);
				program.on("close", () => {
					clearTimeout(late);
					signal?.removeEventListener("abort", stop);
					try {
						resolve(JSON.parse(Buffer.concat(parts).toString("utf8")) as Answer);
					} catch {
						resolve({ kind: "failed", why: "the engine ended without an answer" });
					}
				});
				// It may be gone before it has heard all: what it answered, or that it ended, says so.
				program.stdin.on("error", () => {});
				program.stdin.end(
					JSON.stringify({
						ask,
						service: engine,
						...(needs === undefined || key === undefined ? {} : { key: { name: needs.name, value: key } }),
						folder: own,
						pageSeconds: this.#limits.pageSeconds ?? PAGE_SECONDS,
					}),
				);
			});
			// Nothing it says may carry the key on.
			return key === undefined ? answer : (JSON.parse(JSON.stringify(answer).replaceAll(key, "…")) as Answer);
		} finally {
			await rm(own, { recursive: true, force: true, maxRetries: 3 });
		}
	}
}
