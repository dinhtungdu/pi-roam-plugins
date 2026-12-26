// One run from its beginning to its end: the copy, the app started behind its walls, known to be ready, used step by
// step, all of it written down, and cleared away so that nothing is left.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { copyOf, literal, offerCommands, settingsFor, Walls, without } from "./apart.ts";
import { Browser, browserOn, NO_BROWSER } from "./browser.ts";
import { Film, ffmpegOn, NO_FILM } from "./film.ts";
import { Page, quote, Unable } from "./page.ts";
import { endAll, Follower, type Known, listening, printed, processes } from "./processes.ts";
import { escaped } from "./screen.ts";
import type { Doctor, Over, Run as Record_, Size, Spec, Step, Went } from "./shapes.ts";
import { Terminal } from "./terminal.ts";

/** How long an app may take to be ready, and what is done before it (ms). */
const READY = 120_000;
const PREPARE = 10 * 60_000;
/** How long a wait or a command goes on when nothing else is said (s), and the longest. */
const WAIT = 15;
const COMMAND = 30;
const WAIT_MOST = 180;

/** What of a run is needed to clear it away should all of its programs be gone. Kept beside its record while it goes on. */
export type Alive = { readonly work: string; readonly holder: Known; readonly known: readonly Known[] };

/** What this machine lacks for pages, pictures and films. */
export const missingOn = (home: string): string[] => [
	...(browserOn(home) === undefined ? [NO_BROWSER] : []),
	...(ffmpegOn(process.env.PATH ?? "") === undefined ? [NO_FILM] : []),
];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () =>
	new Promise<number>((resolve, reject) => {
		const server = createServer();
		server.on("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const { port } = server.address() as { port: number };
			server.close(() => resolve(port));
		});
	});
async function put(file: string, value: unknown): Promise<void> {
	await writeFile(`${file}.new`, JSON.stringify(value, undefined, "\t"));
	await rename(`${file}.new`, file);
}
const cut = (text: string, most: number) =>
	text.length > most ? `${text.slice(0, most)}\n… ${text.length - most} more characters` : text;

export class Run {
	readonly #spec: Spec;
	readonly #home: string;
	readonly #work: string;
	readonly #follower: Follower;
	readonly #children: ChildProcess[] = [];
	readonly #film: Film;
	#record: Record_;
	#env: Record<string, string> = {};
	#walls: Walls | undefined;
	#page: Page | undefined;
	#terminal: Terminal | undefined;
	#base = "";
	#tops: readonly string[] = [];
	#cwd = "";
	#log: string[] = [];
	#seenLog = 0;
	#lines: readonly string[] = [];
	/** What is drawn in place of a page, for what has none. */
	#paper = "";
	#saving: Promise<unknown> = Promise.resolve();
	#ending: Promise<Record_> | undefined;
	readonly #over = Promise.withResolvers<void>();
	#timers: ReturnType<typeof setTimeout>[] = [];
	#idle: ReturnType<typeof setTimeout> | undefined;

	private constructor(spec: Spec, home: string, work: string, holder: Known) {
		this.#spec = spec;
		this.#home = home;
		this.#work = work;
		this.#record = {
			run: spec.run,
			folder: spec.folder,
			plan: spec.plan,
			from: Date.now(),
			doctor: null,
			steps: [],
			film: "",
			over: null,
			why: "",
		};
		this.#film = new Film(join(work, "frames"), ffmpegOn(process.env.PATH ?? ""));
		const alive = (known: readonly Known[]) => this.#save("alive.json", { work, holder, known } satisfies Alive);
		this.#follower = new Follower(work, alive);
		alive([]);
		this.#save("record.json", this.#record);
	}

	static async begin(spec: Spec, home: string): Promise<Run> {
		// Not in the project, and short: a socket's address has room for a hundred letters, the app's own ones too.
		const work = await mkdtemp(join(await realpath(existsSync("/tmp") ? "/tmp" : tmpdir()), "drive-"));
		const since = (await processes()).find(({ pid }) => pid === process.pid)?.since ?? "";
		return new Run(spec, home, work, { pid: process.pid, since });
	}

	/** Settles once it has ended, also by itself. */
	get over(): Promise<void> {
		return this.#over.promise;
	}

	get socket(): string {
		return join(this.#work, "s");
	}

	#save(name: string, value: unknown): void {
		this.#saving = this.#saving.then(() => put(join(this.#spec.kept, name), value)).catch(() => undefined);
	}
	#note(change: Partial<Record_>): void {
		this.#record = { ...this.#record, ...change };
		this.#save("record.json", this.#record);
	}

	/** Words as they are kept: no secrets, and no folder that is gone afterwards. */
	#said = (text: string) => without(text.replaceAll(join(this.#work, "app"), ".").replaceAll(this.#work, "~"));

	/** The project's own folder, wherever a command names it, is the copy's here: it must not run or read the files beside it. */
	#here = (text: string) =>
		this.#tops.reduce(
			(words, top) => words.replace(new RegExp(`${literal(top)}(?![\\w.-])`, "g"), () => join(this.#work, "app")),
			text,
		);
	#fill = (text: string, ports: readonly number[]) =>
		this.#here(text)
			.replace(/\{port(\d?)\}/g, (_, n: string) => String(ports[Number(n || 1) - 1] ?? ports[0]))
			.replaceAll("{data}", join(this.#work, "data"))
			.replaceAll("{bin}", join(this.#work, "bin"))
			.replaceAll("{static}", `"${process.execPath}" "${join(import.meta.dirname, "main.ts")}" static`);

	/** Makes the app ready to be used; it throws, in words, where it can't. */
	async start(
		says: (words: string) => void,
	): Promise<{ readonly doctor: Doctor; readonly screen: readonly string[] }> {
		const { spec, work } = { spec: this.#spec, work: this.#work };
		const { plan } = spec;
		this.#timers.push(setTimeout(() => void this.end("long"), spec.long));
		this.#follower.follow();
		says("copying the files");
		const top = (await printed("git", ["-C", spec.folder, "rev-parse", "--show-toplevel"])).trim() || spec.folder;
		const app = join(work, "app");
		const below = relative(await realpath(top), await realpath(spec.folder));
		// The real one first: on a Mac /tmp is also /private/tmp, and the session may know it by either.
		this.#tops = [
			await realpath(top),
			top,
			spec.folder.slice(0, spec.folder.length - below.length).replace(/\/$/, ""),
		].filter((one, nth, all) => all.indexOf(one) === nth && one !== "");
		await Promise.all(["home", "tmp", "bin", "data", "downloads"].map((name) => mkdir(join(work, name))));
		const { commit, changed, leftOut } = await copyOf(top, spec.at, app);
		this.#alive();
		this.#cwd = resolve(app, below, plan.folder);
		if (!existsSync(this.#cwd))
			throw new Unable(
				`There is no folder ${quote(plan.folder)} in the project${spec.at === "" ? "" : ` at ${spec.at}`}.`,
			);

		const ports = [await freePort(), await freePort(), await freePort()];
		const taken = [...new Set((await listening()).map(({ port }) => port))];
		this.#walls = new Walls(work, this.#home, spec.hidden, taken);
		const bins: string[] = [];
		for (let at = this.#cwd; at.startsWith(app); at = dirname(at))
			bins.push(...["node_modules/.bin", ".venv/bin", "venv/bin"].map((name) => join(at, name)).filter(existsSync));
		const path = [...bins, process.env.PATH ?? "", dirname(process.execPath)].join(":");
		this.#env = { ...settingsFor(work, this.#home, path), ...this.#walls.settings, PORT: String(ports[0]) };
		for (const [name, value] of Object.entries(plan.env)) this.#env[name] = this.#fill(value, ports);
		await offerCommands(this.#cwd, work);

		for (const command of plan.prepare) {
			says(`running ${command}`);
			const code = await this.#toItsEnd(this.#fill(command, ports));
			this.#alive();
			if (code !== 0)
				throw new Unable(`${quote(command)} failed before the app could start (${code}):\n${this.#lastWords()}`);
		}

		const program = browserOn(this.#home);
		const missing = missingOn(this.#home);
		const isPage = plan.surface === "web";
		if (program === undefined && isPage) throw new Unable(NO_BROWSER);

		let ready = "";
		let name = await this.#called();
		if (isPage || plan.surface === "service") {
			if (plan.run.length === 0) throw new Unable("The plan has nothing in `run`, so there is nothing to open.");
			says(`starting ${plan.run.join(" and ")}`);
			const begun = plan.run.map((command) => this.#begin(this.#fill(command, ports)));
			const port = await this.#portOf(ports, begun, isPage);
			this.#base = `http://localhost:${port}`;
		}
		if (program !== undefined) {
			const size: Size = isPage ? spec.size : "desktop";
			const browser = Browser.start(program, join(work, "browser"), this.#bare(), (pid) =>
				this.#follower.begins(pid),
			);
			this.#page = new Page(browser, size, spec.theme, taken, this.#film.add);
			this.#film.sees(size);
			await this.#page.open(join(work, "downloads"));
			this.#alive();
		}
		says("waiting until it can be used");
		if (isPage) {
			ready = await this.#pageReady();
			const { title } = await (this.#page as Page).where();
			name = title || name;
		} else if (plan.surface === "service") ready = await this.#serviceReady();
		else {
			this.#terminal = await Terminal.open(
				this.#cwd,
				work,
				this.#env,
				(command) => (this.#walls as Walls).around(command),
				(pid) => this.#follower.begins(pid),
				() => this.#redraw(),
			);
			ready = "the prompt waits for a command";
			if (plan.open !== "") {
				const { code, output } = await this.#terminal.run(plan.open, 60_000);
				if (code !== 0)
					throw new Unable(
						`${quote(plan.open)} ${code === null ? "didn't end" : `failed (${code})`}:\n${cut(this.#said(output), 2_000)}`,
					);
				if (!output.includes(plan.shows))
					throw new Unable(
						`${quote(plan.open)} doesn't say ${quote(plan.shows)}:\n${cut(this.#said(output), 2_000)}`,
					);
				ready = `${quote(plan.open)} ran and ended well`;
			}
			await this.#drawn();
		}
		const doctor: Doctor = {
			name,
			address: this.#base,
			commit,
			changed,
			ready,
			apart: this.#walls.state,
			leftOut,
			missing,
		};
		this.#note({ doctor });
		const opened = isPage
			? `opened ${plan.open || "/"}`
			: plan.surface === "service"
				? `asked for ${plan.open || "/"}`
				: "opened a terminal";
		this.#film.begins();
		await this.#wrote({ did: opened, from: Date.now(), ok: true });
		this.#used();
		return { doctor, screen: this.#lines };
	}

	/** Refuses to go on once it is over. */
	#alive(): void {
		if (this.#ending !== undefined) throw new Unable("The run was stopped.");
	}

	/** The settings the browser begins with: none of the app's. */
	#bare = () => ({
		HOME: join(this.#work, "home"),
		TMPDIR: join(this.#work, "tmp"),
		PATH: "/usr/bin:/bin",
		LANG: "en_US.UTF-8",
	});

	async #called(): Promise<string> {
		const text = await readFile(join(this.#cwd, "package.json"), "utf8").catch(() => "{}");
		try {
			return (JSON.parse(text) as { name?: string }).name ?? this.#spec.folder.split("/").at(-1) ?? "";
		} catch {
			return this.#spec.folder.split("/").at(-1) ?? "";
		}
	}

	#begin(command: string): ChildProcess {
		const [program = "", ...args] = (this.#walls as Walls).around(["/bin/sh", "-c", command]);
		const child = spawn(program, args, {
			cwd: this.#cwd,
			env: this.#env,
			stdio: ["ignore", "pipe", "pipe"],
			detached: true,
		});
		this.#follower.begins(child.pid);
		this.#children.push(child);
		const hears = (text: string) => {
			// biome-ignore lint/suspicious/noControlCharactersInRegex: colours in a log
			const lines = this.#said(text.replace(/\x1b\[[\d;?]*[A-Za-z]/g, ""))
				.split(/\r?\n/)
				.filter((line) => line.trim() !== "");
			if (lines.length === 0) return;
			this.#log.push(...lines);
			if (this.#log.length > 5_000) {
				const over = this.#log.length - 4_000;
				this.#log.splice(0, over);
				this.#seenLog = Math.max(0, this.#seenLog - over);
			}
			void appendFile(join(this.#spec.kept, "log.txt"), `${lines.join("\n")}\n`).catch(() => undefined);
		};
		child.stdout?.setEncoding("utf8").on("data", hears);
		child.stderr?.setEncoding("utf8").on("data", hears);
		child.on("error", (error) => hears(error.message));
		return child;
	}

	#toItsEnd = (command: string) =>
		new Promise<number | string>((resolve) => {
			const child = this.#begin(command);
			const timer = setTimeout(() => {
				resolve("it took more than ten minutes");
				if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
			}, PREPARE);
			child.on("error", () => resolve("it can't be run"));
			child.on("exit", (code, signal) => {
				clearTimeout(timer);
				// Its last words arrive a moment after its end.
				setTimeout(() => resolve(code ?? signal ?? "ended"), 50);
			});
		});
	#lastWords = () => cut(this.#log.slice(-25).join("\n"), 3_000) || "It said nothing.";

	/** The port the app answers on, held by a process of ours: the one it was given, or the one it took instead. */
	async #portOf(ports: readonly number[], begun: readonly ChildProcess[], isPage: boolean): Promise<number> {
		const from = Date.now();
		let first = 0;
		while (Date.now() - from < READY) {
			this.#alive();
			const ended = begun.find(({ exitCode, signalCode }) => exitCode !== null || signalCode !== null);
			if (ended !== undefined && (ended.exitCode !== 0 || begun.length === 1)) {
				const ours = new Set((await this.#follower.look()).map(({ pid }) => pid));
				const goesOn = ended.exitCode === 0 && (await listening()).some(({ pid }) => ours.has(pid));
				if (!goesOn)
					throw new Unable(
						`The app ended by itself (${ended.exitCode ?? ended.signalCode}) before it was ready:\n${this.#lastWords()}`,
					);
			}
			const ours = new Set((await this.#follower.look()).map(({ pid }) => pid));
			const held = (await listening()).filter(({ pid }) => ours.has(pid)).map(({ port }) => port);
			if (held.includes(ports[0] as number)) return ports[0] as number;
			const others = held.filter((port) => !ports.includes(port));
			if (others.length > 0) {
				first ||= Date.now();
				// One that doesn't heed its PORT; but those of a build may come first.
				if (Date.now() - first > 1_500)
					for (const port of others) {
						const type = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(20_000) }).then(
							(answer) => answer.headers.get("content-type") ?? "",
							() => undefined,
						);
						if (type !== undefined && (!isPage || type.includes("html"))) return port;
					}
			}
			await pause(250);
		}
		throw new Unable(
			`Nothing of the app listens on a port after two minutes. It was given ${ports[0]} as PORT:\n${this.#lastWords()}`,
		);
	}

	/** Goes to the first page until it shows something that can be used, not only an answer. */
	async #pageReady(): Promise<string> {
		const page = this.#page as Page;
		const { open, shows } = this.#spec.plan;
		const from = Date.now();
		let why = "";
		while (Date.now() - from < READY) {
			this.#alive();
			try {
				await page.go(new URL(open || "/", this.#base).href);
				for (let looks = 0; looks < 12; looks++) {
					const { status } = await page.where();
					const lines = await page.lines();
					const says = shows === "" || (await page.words()).includes(shows);
					why =
						status >= 400
							? `it answers ${status}`
							: lines.length === 0
								? "the page stays empty"
								: says
									? ""
									: `it doesn't show ${quote(shows)}, but: ${lines.slice(0, 8).join("; ")}`;
					if (why === "")
						return shows === "" ? `the page shows ${lines.length} things` : `the page shows ${quote(shows)}`;
					if (status >= 500) break;
					await pause(500);
				}
				// It was loaded whole more than once by now, so waiting won't fill it.
				if (Date.now() - from > 15_000) break;
			} catch (error) {
				why = error instanceof Error ? error.message : String(error);
				await pause(500);
			}
		}
		throw new Unable(
			`The app answers, but can't be used: ${why}.\n${page.under().slice(-8).join("\n")}\n${this.#lastWords()}`,
		);
	}

	async #serviceReady(): Promise<string> {
		const { open, shows } = this.#spec.plan;
		const from = Date.now();
		let why = "";
		while (Date.now() - from < 40_000) {
			this.#alive();
			try {
				const { status, text } = await this.#ask({ request: open || "/" });
				if (status < 500 && text.includes(shows))
					return `${open || "/"} answers ${status}${shows === "" ? "" : ` and says ${quote(shows)}`}`;
				why = `${open || "/"} answers ${status}: ${cut(text, 400)}`;
			} catch (error) {
				why = String(error);
			}
			await pause(400);
		}
		throw new Unable(`The service can't be used: ${this.#said(why)}\n${this.#lastWords()}`);
	}

	async #ask({
		request,
		method = "GET",
		headers = {},
		body,
	}: Extract<Step, { request: string }>): Promise<{ status: number; text: string }> {
		const url = new URL(request, this.#base);
		if (url.origin !== this.#base) throw new Unable("Only the app of this run is asked: give the path alone.");
		const isJson = body !== undefined && /^\s*[[{]/.test(body);
		const answer = await fetch(url, {
			method,
			redirect: "manual",
			headers: { ...(isJson && { "content-type": "application/json" }), ...headers },
			signal: AbortSignal.timeout(30_000),
			...(body !== undefined && { body }),
		});
		const type = answer.headers.get("content-type") ?? "";
		const raw =
			/json|text|xml|javascript|urlencoded/.test(type) || type === ""
				? await answer.text()
				: `(${(await answer.arrayBuffer()).byteLength} bytes of ${type})`;
		let text = raw;
		if (type.includes("json"))
			try {
				text = JSON.stringify(JSON.parse(raw), undefined, 2);
			} catch {
				// As it came.
			}
		const to = answer.headers.get("location");
		text = this.#said(text);
		const words = `${method} ${url.pathname}${url.search}${body === undefined ? "" : `\n${this.#said(body)}`}`;
		this.#paper = `<b>${escaped(words)}</b>\n\n<i>${answer.status} ${escaped(answer.statusText)}${to === null ? "" : ` → ${escaped(to)}`}</i>\n${escaped(cut(text, 6_000))}`;
		await this.#drawn();
		return { status: answer.status, text: to === null ? text : `→ ${to}\n${text}` };
	}

	/** Draws the terminal or the last answer, for a picture of what has no page; or `paper`, what was looked at underneath. */
	async #drawn(paper = ""): Promise<void> {
		if (this.#page === undefined || this.#spec.plan.surface === "web") return;
		const inside = paper || (this.#terminal?.html() ?? this.#paper);
		await this.#page
			.draw(
				`<!doctype html><meta charset="utf-8"><title>${escaped(this.#record.plan.surface)}</title><style>
				body{margin:0;background:#0d1117;color:#d8dee6}
				pre{margin:0;padding:28px 34px;font:21px/1.31 ui-monospace,"SF Mono",Menlo,"DejaVu Sans Mono",monospace;white-space:${this.#terminal === undefined || paper !== "" ? "pre-wrap" : "pre"};overflow-wrap:anywhere}
				b{color:#fff}i{color:#7ee787;font-style:normal}</style><pre>${inside}</pre>`,
			)
			.catch(() => undefined);
	}
	#drawing: Promise<void> | undefined;
	/** The same while a command goes on, so that the film shows it. */
	#redraw(): void {
		this.#drawing ??= pause(80)
			.then(() => this.#drawn())
			.finally(() => {
				this.#drawing = undefined;
			});
	}

	#used(): void {
		clearTimeout(this.#idle);
		this.#idle = setTimeout(() => void this.end("idle"), this.#spec.idle);
	}

	/** Does the steps in turn, up to the first that can't be done, and says how the screen stands then. */
	async use(
		steps: readonly Step[],
		goesOn: () => boolean,
	): Promise<{ readonly steps: readonly Went[]; readonly screen: readonly string[] }> {
		const all: Went[] = [];
		for (const step of steps) {
			if (!goesOn() || this.#ending !== undefined) break;
			this.#used();
			clearTimeout(this.#idle);
			const from = Date.now();
			let went: Went;
			try {
				const { did, answer = "" } = await this.#does(step);
				const paper =
					"look" in step || "write" in step ? `<b>${escaped(did)}</b>\n\n${escaped(cut(answer, 3_000))}` : "";
				went = await this.#wrote({ did, from, ok: true, answer, paper });
			} catch (error) {
				if (this.#ending !== undefined) break;
				const why = error instanceof Error ? error.message : String(error);
				went = await this.#wrote({ did: wordsOf(step), from, ok: false, why: this.#said(why) });
			}
			this.#used();
			all.push(went);
			if (!went.ok) break;
		}
		return { steps: all, screen: this.#lines };
	}

	async #does(step: Step): Promise<{ readonly did: string; readonly answer?: string }> {
		if ("look" in step) return this.#look(step);
		if ("write" in step) {
			const file = await this.#inside(step.write, true);
			await mkdir(dirname(file), { recursive: true });
			await writeFile(file, this.#here(step.text));
			return { did: `wrote the file ${step.write}`, answer: cut(step.text, 2_000) };
		}
		if ("wait" in step) return { did: await this.#wait(step) };
		if ("request" in step) {
			if (this.#base === "") throw new Unable("There is no service to ask in this run.");
			const { status, text } = await this.#ask(step);
			const { method = "GET", request } = step;
			return { did: `asked ${method} ${request}`, answer: `${status}\n${cut(text, 6_000)}` };
		}
		const terminal = this.#terminal;
		if (terminal !== undefined) {
			if ("run" in step) {
				const { code, output } = await terminal.run(
					this.#here(step.run),
					Math.min(WAIT_MOST, step.seconds ?? COMMAND) * 1_000,
				);
				return {
					did: `ran ${step.run}`,
					answer: `${code === null ? "It goes on and waits: answer it with type and keys, or wait for its words." : `It ended with ${code}.`}\n${cut(this.#said(output), 6_000)}`,
				};
			}
			if ("type" in step) {
				await terminal.type(step.type);
				return { did: `typed ${quote(step.type)}` };
			}
			if ("keys" in step) {
				if (!(await terminal.key(step.keys)))
					throw new Unable(
						`A terminal has no key ${quote(step.keys)}. It has Enter, Tab, Escape, ArrowDown, Control+C and the like.`,
					);
				return { did: `pressed the keys ${step.keys}` };
			}
			throw new Unable("There is a terminal here and no page: use run, type, keys, wait, write and look.");
		}
		if ("run" in step)
			throw new Unable("There is no terminal in this run. Start with the surface `command` to use one.");
		const page = this.#page;
		if (page === undefined || this.#spec.plan.surface !== "web")
			throw new Unable("There is a service here and no page: use request, wait, write and look.");
		if ("go" in step) {
			const { go } = step;
			if (/^(back|forward|reload)$/.test(go)) {
				await page.go(go);
				return { did: go === "reload" ? "loaded the page again" : `went ${go}` };
			}
			// As the page there is called: a sign-in at 127.0.0.1 is none at localhost.
			const isOurs = (address: URL) => address.host.replace("127.0.0.1", "localhost") === new URL(this.#base).host;
			const now = new URL((await page.where()).url);
			const url = new URL(go, isOurs(now) ? now : this.#base);
			if (!isOurs(url)) throw new Unable("Only the app of this run is opened: give the path alone.");
			await page.go(url.href);
			return { did: `went to ${url.pathname}${url.search}` };
		}
		if ("show" in step) {
			const { show } = step;
			if (show === "phone" || show === "desktop") {
				this.#film.sees(show);
				await page.show(show);
			} else await page.light(show);
			await page.settled();
			return {
				did:
					show === "phone" || show === "desktop"
						? `looked at it at the size of a ${show}`
						: `looked at it in ${show}`,
			};
		}
		return { did: await page.does(step) };
	}

	async #wait({ wait, gone = false, seconds = WAIT }: Extract<Step, { wait: string }>): Promise<string> {
		const from = Date.now();
		const most = Math.min(WAIT_MOST, seconds) * 1_000;
		const words = async () => {
			if (this.#terminal !== undefined) return this.#terminal.lines(true).join("\n");
			if (this.#spec.plan.surface === "web")
				return ((await this.#page?.words().catch(() => "")) ?? "").replace(/\s+/g, " ");
			return this.#log.join("\n");
		};
		while (Date.now() - from < most) {
			this.#alive();
			if ((await words()).includes(wait) !== gone) {
				await this.#page?.settled(2_000);
				return `waited until ${quote(wait)} ${gone ? "was gone" : "was there"}`;
			}
			await pause(200);
		}
		throw new Unable(
			`${quote(wait)} ${gone ? "is still there" : "didn't come"} after ${Math.round(most / 1_000)} seconds.`,
		);
	}

	/** The whole path of a file of this run; nothing outside of it is touched. */
	async #inside(at: string, isNew = false): Promise<string> {
		const path = at.startsWith("~/") ? join(this.#work, at.slice(2)) : resolve(this.#cwd, this.#fill(at, []));
		const real = isNew ? path : await realpath(path).catch(() => undefined);
		if (real === undefined) throw new Unable(`There is no ${quote(at)} in this run.`);
		if (!real.startsWith(`${this.#work}/`)) throw new Unable(`${quote(at)} is outside of this run.`);
		return real;
	}

	/** Looks underneath, and changes nothing there. */
	async #look({
		look,
		at = "",
		query = "",
	}: Extract<Step, { look: string }>): Promise<{ readonly did: string; readonly answer: string }> {
		if (look === "log") return { did: "looked at the app's log", answer: this.#lastWords() };
		const path = await this.#inside(at || ".");
		if (look === "files") {
			const names = (await readdir(path, { withFileTypes: true })).filter(({ name }) => name !== "node_modules");
			const answer = names
				.map((one) => (one.isDirectory() ? `${one.name}/` : one.name))
				.sort()
				.slice(0, 200)
				.join("\n");
			return { did: `looked at the files in ${at || "the project"}`, answer };
		}
		if (look === "file") {
			if ((await stat(path)).size > 4 << 20) throw new Unable(`${quote(at)} is too large to look at.`);
			return { did: `looked at the file ${at}`, answer: cut(this.#said(await readFile(path, "utf8")), 6_000) };
		}
		const { DatabaseSync } = await import("node:sqlite");
		const base = new DatabaseSync(path, { readOnly: true });
		try {
			const asked = query || "SELECT name FROM sqlite_master WHERE type = 'table'";
			const rows = base.prepare(asked).all();
			return {
				did: `looked at the rows in ${at}: ${asked}`,
				answer: `${rows.length} rows\n${cut(
					this.#said(
						rows
							.slice(0, 100)
							.map((row) => JSON.stringify(row))
							.join("\n"),
					),
					6_000,
				)}`,
			};
		} finally {
			base.close();
		}
	}

	/** Writes a step down with what changed on the screen, what happened underneath, and a picture. */
	async #wrote({
		did,
		from,
		ok,
		why = "",
		answer = "",
		paper = "",
	}: {
		did: string;
		from: number;
		ok: boolean;
		why?: string;
		answer?: string;
		paper?: string;
	}): Promise<Went> {
		const page = this.#page;
		const isPage = this.#spec.plan.surface === "web";
		await this.#drawing;
		await this.#drawn(paper);
		const before = this.#lines;
		const now = isPage
			? ((await page?.lines().catch(() => [])) ?? [])
			: (this.#terminal?.lines().map(this.#said) ?? []);
		this.#lines = now;
		const n = this.#record.steps.length + 1;
		const file = join(this.#spec.kept, "pictures", `${n}.jpg`);
		await mkdir(dirname(file), { recursive: true });
		const picture = page !== undefined && (await page.picture(file).catch(() => false)) ? file : "";
		const log = this.#log.slice(this.#seenLog).slice(-12);
		this.#seenLog = this.#log.length;
		const went: Went = {
			n,
			did: this.#said(did),
			ok,
			why,
			appeared: isPage && n > 1 ? unlike(now, before) : [],
			went: isPage && n > 1 ? unlike(before, now) : [],
			answer,
			under: [
				...(isPage ? (page?.under() ?? []) : []).map(this.#said).slice(-30),
				...log.map((line) => `log: ${cut(line, 300)}`),
			],
			picture,
			at: from,
			took: Date.now() - from,
		};
		this.#note({ steps: [...this.#record.steps, went] });
		return went;
	}

	/** Ends it: the film, the record, and every process and file of it gone. Whoever asks a second time waits for the first. */
	end(why: Over["why"], words = ""): Promise<Record_> {
		this.#ending ??= (async () => {
			clearTimeout(this.#idle);
			for (const timer of this.#timers) clearTimeout(timer);
			// A film is for whoever comes back for it; with Pi gone or going, to be gone comes first.
			const film =
				why === "lost"
					? ""
					: await this.#film
							.made(join(this.#spec.kept, "film.mp4"), this.#page?.touches ?? [], (pid) =>
								this.#follower.begins(pid),
							)
							.catch(() => "");
			await this.#follower.look();
			this.#follower.close();
			const left = await endAll(this.#work, this.#follower.known);
			await rm(this.#work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
			this.#note({ film, why: this.#said(words), over: { why, left, at: Date.now() } });
			await this.#saving;
			if (left === 0) await rm(join(this.#spec.kept, "alive.json"), { force: true });
			this.#over.resolve();
			return this.#record;
		})();
		return this.#ending;
	}
}

/** The lines of `these` that aren't in `those`, each as often as it is more. */
function unlike(these: readonly string[], those: readonly string[]): string[] {
	const count = new Map<string, number>();
	for (const line of those) count.set(line, (count.get(line) ?? 0) + 1);
	const more = these.filter((line) => {
		const left = count.get(line) ?? 0;
		count.set(line, left - 1);
		return left <= 0;
	});
	return more.length > 40 ? [...more.slice(0, 40), `… and ${more.length - 40} more`] : more;
}

/** What was to be done, for a step that could not be. */
function wordsOf(step: Step): string {
	const [[what, value] = ["", ""]] = Object.entries(step);
	return `${what} ${typeof value === "string" ? quote(value) : String(value)}`;
}
