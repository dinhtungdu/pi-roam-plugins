// Voice mode's speech server (`bin/`, built from `speech/`), as a process of the Pi's server: it
// listens on this machine only, on a free port, with a token made for each start; it ends with the Pi (its standard
// input closes), and one that dies is started again. Its models are downloaded once, on its own, into the Pi's cache.
// From Mario Zechner's voice mode (own-process.ts), without fetching the program itself.

import { type ChildProcess, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { access, constants, cp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

/** How long the server may take to listen, and to answer or end when asked. */
const START_MS = 30_000;
const ANSWER_MS = 10_000;
const STOP_MS = 3_000;

/** How often its download is asked about. */
const POLL_MS = 1_000;

/** The wait before a dead server is started again: doubled each time, from the first again once one ran a minute. */
const FIRST_RETRY_MS = 1_000;
const LAST_RETRY_MS = 60_000;
const STEADY_MS = 60_000;

/** What of the Pi's environment the server gets: what a system or a network needs, never the Pi's own secrets. */
const PASSED =
	/^(SystemRoot|windir|TEMP|TMP|TMPDIR|HOME|USERPROFILE|LOCALAPPDATA|https?_proxy|no_proxy|all_proxy|VOICE_\w+)$/i;

/** Where the server is and what it is doing: `total` and `done` in bytes, while it downloads. */
export type OwnProgress = {
	readonly phase: "off" | "starting" | "downloading" | "ready" | "failed";
	readonly done: number;
	readonly total: number;
	readonly problem: string | null;
};

export const OFF: OwnProgress = { phase: "off", done: 0, total: 0, problem: null };

/** A running server's address on this machine and its token. */
export type OwnAddress = { readonly url: string; readonly token: string };

/** Puts `bytes` at `folder`/`name`, executable, whole or not at all. */
async function put(folder: string, name: string, bytes: Uint8Array): Promise<void> {
	const part = join(folder, `${name}.${randomBytes(4).toString("hex")}.part`);
	try {
		await writeFile(part, bytes, { mode: 0o755 });
		await rename(part, join(folder, name));
	} finally {
		await rm(part, { force: true });
	}
}

/** Removes every file of `folder` but `name`. */
async function onlyIn(folder: string, name: string): Promise<void> {
	for (const other of await readdir(folder))
		if (other !== name) await rm(join(folder, other), { force: true }).catch(() => {});
}

/**
 * A copy of `file` in `folder`, by its content, made once: the plugin's own file may be replaced while the server runs
 * and may have lost its executable bit. Copies of other contents are removed.
 */
export async function installed(file: string, folder: string): Promise<string> {
	const bytes = await readFile(file);
	const name = `pi-speech-${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}`;
	const path = join(folder, name);
	await mkdir(folder, { recursive: true });
	await access(path).catch(() => put(folder, name, bytes));
	await onlyIn(folder, name);
	return path;
}

const there = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

type OwnOptions = {
	/** The server's file. */
	readonly file: string;
	/** Its own folder: `bin/` (its copy) and `models/`. */
	readonly folder: string;
	/** Where another plugin may have the same models already: taken from there. */
	readonly others?: string;
	/** What the server is told by its environment. */
	readonly env?: Readonly<Record<string, string>>;
	readonly onProgress: (progress: OwnProgress) => void;
	readonly log: (line: string) => void;
	readonly firstRetryMs?: number;
};

/** Keeps the server running while it is wanted (`want`), telling each change (`onProgress`). */
export class OwnProcess {
	readonly #options: OwnOptions;
	#wanted = false;
	#closed = false;
	#progress = OFF;
	#address: OwnAddress | undefined;
	#child: ChildProcess | undefined;
	#running: Promise<void> | undefined;
	#wake: () => void = () => {};

	constructor(options: OwnOptions) {
		this.#options = options;
	}

	/** The folder of its models, nobody else's. */
	get #modelsFolder(): string {
		return join(this.#options.folder, "models");
	}

	/** The server's address once it can speak and listen. */
	get address(): OwnAddress | undefined {
		return this.#progress.phase === "ready" ? this.#address : undefined;
	}

	/** Starts the server, or stops it. */
	want(wanted: boolean): void {
		if (this.#closed || wanted === this.#wanted) return;
		this.#wanted = wanted;
		this.#wake();
		if (wanted) this.#start();
		else void this.#stop();
	}

	#start(): void {
		this.#running ??= this.#run().finally(() => {
			this.#running = undefined;
		});
	}

	/** Tries again now: a failed download, or a server waiting to be started again. */
	retry(): void {
		this.#wake();
	}

	async close(): Promise<void> {
		this.want(false);
		this.#closed = true;
		await this.#running;
	}

	#say(phase: OwnProgress["phase"], change: Partial<OwnProgress> = {}): void {
		this.#progress = { ...OFF, phase, ...change };
		this.#options.onProgress(this.#progress);
	}

	/** Waits `ms`, or until something is asked of the keeper. */
	#pause(ms: number): Promise<void> {
		return new Promise((resolve) => {
			const timer = setTimeout(resolve, ms);
			this.#wake = () => {
				clearTimeout(timer);
				resolve();
			};
		});
	}

	async #run(): Promise<void> {
		const first = this.#options.firstRetryMs ?? FIRST_RETRY_MS;
		let wait = first;
		while (this.#wanted) {
			const started = Date.now();
			let problem: string;
			try {
				this.#say("starting");
				problem = await this.#serve();
			} catch (error) {
				problem = error instanceof Error ? error.message : String(error);
			}
			await this.#stop();
			if (!this.#wanted) break;
			if (Date.now() - started > STEADY_MS) wait = first;
			this.#options.log(`the speech server stopped (${problem}); starting it again in ${wait / 1000} s`);
			this.#say("failed", { problem });
			await this.#pause(wait);
			wait = Math.min(wait * 2, LAST_RETRY_MS);
		}
		this.#say("off");
	}

	/** Runs one server until it ends or isn't wanted: why it ended. */
	async #serve(): Promise<string> {
		const { file, folder, log } = this.#options;
		if (!(await there(file)))
			throw new Error("its speech server isn't built: run speech/build.sh in packages/dictation");
		const path = await installed(file, join(folder, "bin"));
		await this.#borrow();
		const token = randomBytes(32).toString("hex");
		const passed = Object.fromEntries(Object.entries(process.env).filter(([name]) => PASSED.test(name)));
		if (!this.#wanted) return "not wanted";
		const child = spawn(path, ["serve", "--with-parent", "--data", this.#modelsFolder], {
			env: { ...passed, ...this.#options.env, VOICE_TOKEN: token, HOST: "127.0.0.1", PORT: "0" },
			stdio: ["pipe", "pipe", "pipe"],
		});
		this.#child = child;
		// A write to a process that is gone fails here, not as an uncaught error.
		child.stdin.on("error", () => {});
		let last = "";
		createInterface({ input: child.stderr }).on("line", (line) => {
			last = line;
			log(line);
		});
		const ended = new Promise<string>((resolve) => {
			child.once("error", (error) => resolve(error.message));
			child.once("exit", (code, signal) => resolve(last || `exit ${code ?? signal}`));
		});
		const port = await Promise.race([
			ended.then((why) => Promise.reject(new Error(why))),
			listening(child),
			this.#late(START_MS, "the speech server did not start"),
		]);
		this.#address = { url: `http://127.0.0.1:${port}`, token };
		let over: string | undefined;
		void ended.then((why) => {
			over = why;
			this.#wake();
		});
		await this.#models(() => over !== undefined);
		return over ?? (await ended);
	}

	/** Has the models another plugin downloaded before, so they needn't come again. */
	async #borrow(): Promise<void> {
		const { others } = this.#options;
		if (others === undefined || (await there(this.#modelsFolder)) || !(await there(others))) return;
		// On this disk a copy takes no room, and what is missing of it the server fetches.
		const part = `${this.#modelsFolder}.part`;
		await rm(part, { recursive: true, force: true });
		await cp(others, part, { recursive: true, mode: constants.COPYFILE_FICLONE });
		await rename(part, this.#modelsFolder);
	}

	#late(ms: number, why: string): Promise<never> {
		return new Promise((_, reject) => setTimeout(() => reject(new Error(why)), ms).unref());
	}

	/** Has the models downloaded and tells how far they are, until they are there or `over`. */
	async #models(over: () => boolean): Promise<void> {
		let asked = false;
		while (this.#wanted && !over()) {
			const report = await this.#ask("GET", "/models").catch((error: Error) => {
				if (over()) return undefined;
				throw error;
			});
			if (report === undefined) return;
			const { state, done, total, error } = report;
			if (state === "ready") return this.#say("ready");
			if (state === "failed" && asked) {
				this.#say("failed", { done, total, problem: error ?? "the download failed" });
				await this.#pause(LAST_RETRY_MS);
				asked = false;
				continue;
			}
			this.#say("downloading", { done, total });
			if (state !== "downloading") {
				await this.#ask("POST", "/models/download");
				asked = true;
			}
			await this.#pause(POLL_MS);
		}
	}

	async #ask(method: string, path: string) {
		const { url, token } = this.#address!;
		const reply = await fetch(`${url}${path}`, {
			method,
			headers: { Authorization: `Bearer ${token}` },
			signal: AbortSignal.timeout(ANSWER_MS),
		});
		if (!reply.ok) throw new Error(`the speech server answered HTTP ${reply.status}`);
		return (await reply.json()) as { state: string; done: number; total: number; error: string | null };
	}

	/** Ends the server: asked by closing its input, killed when it doesn't. */
	async #stop(): Promise<void> {
		const child = this.#child;
		this.#child = undefined;
		this.#address = undefined;
		if (child === undefined || child.pid === undefined || child.exitCode !== null || child.signalCode !== null)
			return;
		const ended = new Promise<void>((resolve) => child.once("exit", () => resolve()));
		child.stdin?.end();
		const timer = setTimeout(() => child.kill("SIGKILL"), STOP_MS);
		await ended;
		clearTimeout(timer);
	}
}

/** The port the server says it listens on, its first line. */
function listening(child: ChildProcess): Promise<number> {
	return new Promise((resolve, reject) => {
		createInterface({ input: child.stdout! }).once("line", (line) => {
			try {
				const port = (JSON.parse(line) as { listening?: unknown }).listening;
				if (typeof port !== "number") throw new Error();
				resolve(port);
			} catch {
				reject(new Error(`the speech server said ${JSON.stringify(line.slice(0, 200))}`));
			}
		});
	});
}
