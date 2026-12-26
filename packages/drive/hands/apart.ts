// A place of its own for a run: a throwaway copy of the files as they are, an empty home, none of the person's settings,
// and walls: it reaches neither the internet nor any program that was there before it, and writes nowhere else but to the system's temporary folder.
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, constants, copyFile, lstat, mkdir, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join, sep } from "node:path";
import { printed } from "./processes.ts";

/** Folders with what a project was built from or needs: ignored by git, and still taken along. */
const NEEDED = new Set(["node_modules", "vendor", "target", ".bundle", "Pods", "deps", "_build", "bower_components"]);
/** The same, but full of whole paths to where they are and to the project beside them: the copy's stand in the copy. */
const MOVED = new Set([".venv", "venv"]);
/** What may hold secrets or a person's own data. An example of settings is meant to be read. */
const SECRET = /^(\.env(?!.*(example|sample|template|dist$)).*|.*\.(pem|key|p12|pfx|keystore)|id_(rsa|ed25519|ecdsa))$/;
const DATA = /\.(sqlite3?|db)(-\w+)?$/;

export type Copy = {
	readonly commit: string;
	readonly changed: number;
	readonly leftOut: string[];
};

const git = (folder: string, ...args: string[]) => printed("git", ["-C", folder, ...args]);

async function inTurn<T>(all: readonly T[], atOnce: number, does: (one: T) => Promise<void>): Promise<void> {
	let next = 0;
	await Promise.all(
		Array.from({ length: atOnce }, async () => {
			for (let one = all[next++]; one !== undefined; one = all[next++]) await does(one);
		}),
	);
}

const done = (program: string, args: readonly string[]) =>
	new Promise<boolean>((resolve) => {
		execFile(program, args, { maxBuffer: 16 << 20 }, (error) => resolve(error === null));
	});

/** A folder with all in it, taking no space where the disk can share it. */
async function clone(from: string, to: string): Promise<void> {
	await mkdir(dirname(to), { recursive: true });
	const quick = process.platform === "darwin" ? ["-Rcp", from, to] : ["-a", "--reflink=auto", from, to];
	if (!(await done("cp", quick))) await done("cp", ["-Rp", from, to]);
}

/** Words as they are, for a pattern. */
export const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Files a Python environment keeps whole paths in, and how large one is at most. */
const PATHS = /\.(pth|egg-link|py|cfg|json|txt|csh|fish|nu|ps1|bat)$|^[^.]+$/;
const PATHS_MOST = 1 << 20;

/**
 * An environment of Python in the copy, that runs the copy's own files: an install that is only a pointer to the project
 * (`pip install -e`, `uv sync`) would otherwise run the files as they are now, whatever the copy has.
 */
async function moveIn(from: string, to: string, top: string, app: string): Promise<void> {
	await clone(from, to);
	const were = [...new Set([top, await realpath(top)])].map(literal);
	const old = new RegExp(`(?:${were.join("|")})(?![\\w.-])`, "g");
	const libraries = await readdir(join(to, "lib")).catch(() => []);
	for (const folder of ["", "bin", ...libraries.map((name) => join("lib", name, "site-packages"))]) {
		const all = await readdir(join(to, folder), { withFileTypes: true }).catch(() => []);
		await inTurn(all, 24, async (one) => {
			const file = join(to, folder, one.name);
			if (!one.isFile() || !PATHS.test(one.name) || (await lstat(file)).size > PATHS_MOST) return;
			const text = await readFile(file, "utf8");
			const now = text.replace(old, () => app);
			if (now !== text) await writeFile(file, now);
		});
	}
}

/** Copies the project at `top` to `to`: its files as they are, or as they were at the commit `at`. */
export async function copyOf(top: string, at: string, to: string): Promise<Copy> {
	await mkdir(to, { recursive: true });
	const inGit = (await git(top, "rev-parse", "--is-inside-work-tree")).trim() === "true";
	if (!inGit) {
		if (at !== "") throw new Error("There is no git repository here, so no older version of it either.");
		return { commit: "", changed: 0, leftOut: await copyPlain(top, to) };
	}
	const commit = (await git(top, "rev-parse", "--short", at === "" ? "HEAD" : `${at}^{commit}`)).trim();
	if (at !== "" && commit === "") throw new Error(`There is no version called ${at} here.`);
	const leftOut: string[] = [];
	const kept = (path: string) => {
		if (!SECRET.test(basename(path))) return true;
		leftOut.push(path);
		return false;
	};
	let changed = 0;
	if (at === "") {
		const listed = await git(top, "ls-files", "-coz", "--exclude-standard");
		const files = [...new Set(listed.split("\0"))].filter((path) => path !== "" && kept(path));
		await inTurn(files, 24, (path) => copyOne(join(top, path), join(to, path)));
		changed = (await git(top, "status", "--porcelain")).split("\n").filter((line) => line !== "").length;
	} else {
		await archived(top, commit, to);
		const listed = (await git(top, "ls-tree", "-r", "--name-only", "-z", commit)).split("\0");
		for (const path of listed.filter((one) => one !== "" && !kept(one))) await done("rm", ["-f", join(to, path)]);
	}
	const ignored = (await git(top, "ls-files", "-oiz", "--exclude-standard", "--directory"))
		.split("\0")
		.filter((path) => path !== "")
		.map((path) => path.replace(/\/$/, ""));
	for (const path of ignored) {
		if (NEEDED.has(basename(path))) await clone(join(top, path), join(to, path));
		else if (MOVED.has(basename(path))) await moveIn(join(top, path), join(to, path), top, to);
		else if (SECRET.test(basename(path))) leftOut.push(path);
	}
	return { commit, changed, leftOut };
}

async function copyOne(from: string, to: string): Promise<void> {
	const is = await lstat(from).catch(() => undefined);
	// Deleted but not committed yet, or a repository inside this one.
	if (is === undefined || is.isDirectory()) return;
	await mkdir(dirname(to), { recursive: true });
	if (is.isSymbolicLink()) await done("cp", ["-RP", from, to]);
	else if (is.isFile()) await copyFile(from, to, constants.COPYFILE_FICLONE);
}

const archived = (top: string, commit: string, to: string) =>
	new Promise<void>((resolve, reject) => {
		const pack = spawn("git", ["-C", top, "archive", commit], { stdio: ["ignore", "pipe", "ignore"] });
		const unpack = spawn("tar", ["-xf", "-", "-C", to], { stdio: [pack.stdout, "ignore", "ignore"] });
		pack.on("error", reject);
		unpack.on("error", reject);
		unpack.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${commit} could not be unpacked.`))));
	});

/** A project without git: all but what may hold secrets or data. */
async function copyPlain(top: string, to: string): Promise<string[]> {
	const leftOut: string[] = [];
	const walk = async (below: string): Promise<void> => {
		for (const each of await readdir(join(top, below), { withFileTypes: true })) {
			const path = join(below, each.name);
			if (each.name === ".git" || each.name === ".DS_Store") continue;
			if (SECRET.test(each.name) || DATA.test(each.name)) leftOut.push(path);
			else if (each.isDirectory() && NEEDED.has(each.name)) await clone(join(top, path), join(to, path));
			else if (each.isDirectory() && MOVED.has(each.name)) await moveIn(join(top, path), join(to, path), top, to);
			else if (each.isDirectory()) {
				await mkdir(join(to, path), { recursive: true });
				await walk(path);
			} else await copyOne(join(top, path), join(to, path));
		}
	};
	await walk("");
	return leftOut;
}

/** Tools kept in the person's home that a project is run with. Read only, and nothing with a sign-in in it. */
const TOOLS: Readonly<Record<string, string>> = {
	RUSTUP_HOME: ".rustup",
	GOMODCACHE: "go/pkg/mod",
	PYENV_ROOT: ".pyenv",
	RBENV_ROOT: ".rbenv",
	VOLTA_HOME: ".volta",
	COREPACK_HOME: ".cache/node/corepack",
	MIX_HOME: ".mix",
};

/** The settings a run begins with: none of the person's, and what keeps programs from asking, calling home or opening a window. */
export function settingsFor(work: string, home: string, path: string): Record<string, string> {
	const tools = Object.entries(TOOLS)
		.map(([name, at]) => [name, process.env[name] || join(home, at)] as const)
		.filter(([, at]) => existsSync(at));
	return {
		PATH: `${join(work, "bin")}:${path}`,
		HOME: join(work, "home"),
		TMPDIR: join(work, "tmp"),
		USER: "ann",
		LOGNAME: "ann",
		SHELL: "/bin/sh",
		LANG: "en_US.UTF-8",
		TERM: "xterm-256color",
		HOST: "127.0.0.1",
		BROWSER: "none",
		DO_NOT_TRACK: "1",
		NEXT_TELEMETRY_DISABLED: "1",
		ASTRO_TELEMETRY_DISABLED: "1",
		NO_UPDATE_NOTIFIER: "1",
		npm_config_update_notifier: "false",
		npm_config_audit: "false",
		npm_config_fund: "false",
		PYTHONDONTWRITEBYTECODE: "1",
		PYTHONUNBUFFERED: "1",
		GOTOOLCHAIN: "local",
		HEX_OFFLINE: "1",
		...Object.fromEntries(tools),
	};
}

/** The commands a package offers, by name, as an install would put them in the PATH. */
export async function offerCommands(folder: string, work: string): Promise<void> {
	const text = await readFile(join(folder, "package.json"), "utf8").catch(() => "");
	if (text === "") return;
	const { name = "", bin } = JSON.parse(text) as { name?: string; bin?: string | Record<string, string> };
	const all = typeof bin === "string" ? { [name.slice(name.indexOf("/") + 1)]: bin } : (bin ?? {});
	for (const [called, at] of Object.entries(all)) {
		if (called === "" || called.includes(sep)) continue;
		const file = join(folder, at);
		const first = (await readFile(file, "utf8").catch(() => "")).split("\n")[0] ?? "";
		const by = /^#!.*\b(?:sh|bash|python3?|ruby)\b/.test(first) ? "" : "node ";
		await writeFile(join(work, "bin", called), `#!/bin/sh\nexec ${by}"${file}" "$@"\n`);
		await chmod(join(work, "bin", called), 0o755);
		if (by === "") await chmod(file, 0o755).catch(() => undefined);
	}
}

const quoted = (text: string) => JSON.stringify(text);
/** What nobody but the person reads: keys, sign-ins, mail, browsers. */
const PRIVATE = [
	".ssh",
	".aws",
	".gnupg",
	".kube",
	".docker",
	".netrc",
	".npmrc",
	".pypirc",
	".git-credentials",
	".config/gh",
	".config/gcloud",
	".claude",
	".codex",
	".cargo/credentials.toml",
	"Library/Keychains",
	"Library/Mail",
	"Library/Messages",
	"Library/Cookies",
	"Library/Safari",
	"Library/Application Support/Google",
];
const SANDBOX = "/usr/bin/sandbox-exec";

export class Walls {
	/** `closed`: they hold. `open`: this machine has none, only settings that most programs heed. */
	readonly state: "closed" | "open";
	readonly #rules: string;

	/** `taken`: the ports others listen on already. */
	constructor(work: string, home: string, hidden: readonly string[], taken: readonly number[]) {
		this.state = process.platform === "darwin" && existsSync(SANDBOX) ? "closed" : "open";
		const below = (folders: readonly string[]) => folders.map((folder) => `(subpath ${quoted(folder)})`).join(" ");
		this.#rules = [
			"(version 1)",
			"(allow default)",
			"(deny network-outbound (remote ip))",
			'(allow network-outbound (remote ip "localhost:*"))',
			...taken.map((port) => `(deny network-outbound (remote ip "localhost:${port}"))`),
			// A database's or Docker's own door on this machine.
			"(deny network-outbound (remote unix-socket))",
			`(allow network-outbound (remote unix-socket (subpath ${quoted(work)})))`,
			'(allow network-outbound (literal "/private/var/run/mDNSResponder"))',
			"(deny file-write*)",
			// The system's own place for passing files: some programs take it whatever TMPDIR says.
			`(allow file-write* ${below(["/private/tmp", "/private/var/folders", "/dev"])})`,
			`(deny file-read* ${below([...PRIVATE.map((name) => join(home, name)), ...hidden])})`,
			"(deny signal)",
			"(allow signal (target same-sandbox))",
			'(deny process-exec (literal "/usr/bin/open") (literal "/usr/bin/osascript"))',
		].join("\n");
	}

	/** `command` behind the walls. */
	around(command: readonly string[]): readonly string[] {
		return this.state === "closed" ? [SANDBOX, "-p", this.#rules, ...command] : command;
	}

	/** Where there are no walls: settings by which most programs don't get out. */
	get settings(): Record<string, string> {
		if (this.state === "closed") return {};
		const nowhere = "http://127.0.0.1:9";
		return {
			HTTP_PROXY: nowhere,
			HTTPS_PROXY: nowhere,
			http_proxy: nowhere,
			https_proxy: nowhere,
			NO_PROXY: "localhost,127.0.0.1,::1",
			no_proxy: "localhost,127.0.0.1,::1",
			NODE_USE_ENV_PROXY: "1",
		};
	}
}

/** What looks like a secret, whoever's it is, out of any words that are kept. */
export const without = (text: string): string =>
	text
		// An address of the run's own with a key in it, such as a sign-in link the app prints, is made up like all of it.
		.split(/(https?:\/\/(?:localhost|127\.0\.0\.1)[:/]\S*)/)
		.map((part, n) => (n % 2 === 1 ? part : hidden(part)))
		.join("");
const hidden = (text: string): string =>
	text
		.replace(/\b(sk|pk|rk|ghp|gho|ghs|github_pat|glpat|xox[abps])[-_][A-Za-z0-9_-]{12,}/g, "•••")
		.replace(/\bAKIA[0-9A-Z]{16}\b/g, "•••")
		.replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/g, "•••")
		.replace(
			/(\b(?:authorization|bearer|password|passwd|secret|token|api[_-]?key)\b["']?\s*[:=]?\s*(?:bearer\s+)?["']?)[^\s"',;&]{8,}/gi,
			"$1•••",
		)
		.replace(/(\w+:\/\/[^\s:/@]+:)[^\s@/]+@/g, "$1•••@")
		.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, "•••");
