// Git and the disk on a session's machine: finding a repository, making a worktree of it at once, and bringing its work
// back. Every command is the program itself, without a shell, but for the one script that clones folders. Nothing here
// knows a session or a person.
//
// A worktree is quick because one is always made ahead (the spare): a checkout with the ignored files (node_modules,
// .env, a build) cloned in, copy on write, so it takes no space until it changes. Taking it is a rename and a branch.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { homeOf } from "./layout.ts";
import { type Out, ProgramError, run } from "./where.ts";

/** A repository as a folder in it finds it. */
export type Repo = {
	/** The main folder: the one that holds `.git` itself. */
	readonly root: string;
	/** The folder asked about, below the checkout's top (`""`: the top itself). */
	readonly below: string;
	/** The folder asked about is in a worktree already, not in the main folder. */
	readonly linked: boolean;
};

/** How a worktree stands against the branch it came from. */
export type Standing = {
	/** Files changed and not committed. */
	readonly dirty: number;
	/** Commits the base doesn't have. */
	readonly ahead: number;
	/** Commits of the base's the worktree doesn't have. */
	readonly behind: number;
};

export type Updated = { readonly kind: "updated" } | { readonly kind: "conflict"; readonly files: readonly string[] };
export type Landed =
	| { readonly kind: "conflict"; readonly files: readonly string[] }
	| {
			readonly kind: "landed";
			readonly commits: number;
			/** It is on the server the repository is shared through, not on this machine alone. */
			readonly pushed: boolean;
			/** The main folder's own branch has it too. */
			readonly local: boolean;
	  };

/** What was taken along: the files, and whether the folder they came from is rid of them. */
export type Taken = { readonly files: readonly string[]; readonly away: boolean };

/** A commit's subject and the rest of its message. */
export type Said = { readonly subject: string; readonly body: string };

/** In seconds; the long one also for the hooks a repository runs before a push. */
export const QUICK = 30;
export const SLOW = 10 * 60;
/** A session waits for this at its start: without a network it goes on with what is here. */
const START = 10;
const ENV = { GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true", GIT_PAGER: "cat", LC_ALL: "C" };

/** Clones each pair of arguments, from and to: whole folders at once where the disk can (APFS), else file by file. */
const CLONE = `
one() {
	mkdir -p "$(dirname "$2")"
	if [ "$(uname)" = Darwin ]; then
		/usr/bin/perl -e 'exit(syscall(462, -2, $ARGV[0], -2, $ARGV[1], 1) == 0 ? 0 : 1)' "$1" "$2" 2>/dev/null && return
		cp -Rcp "$1" "$2" 2>/dev/null || { rm -rf "$2"; cp -Rp "$1" "$2"; }
	else
		cp -a --reflink=auto "$1" "$2" 2>/dev/null || { rm -rf "$2"; cp -Rp "$1" "$2"; }
	fi
}
while [ $# -gt 1 ]; do
	one "$1" "$2" || exit 1
	shift 2
done`;

/** Files that say what is in the folder they lie in: a package manager rewrites them, though the folder's date stays. */
const TELLING = [".package-lock.json", ".modules.yaml", ".yarn-integrity", ".yarn-state.yml", "pyvenv.cfg"];

const last = (path: string) => path.slice(path.lastIndexOf("/") + 1);
/** What git lists with \0 between. */
const names = (listed: string) => listed.split("\0").filter((name) => name !== "");
const above = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";

const spareOf = (root: string) => `${homeOf(root)}/.spare`;
const noteOf = (root: string) => `${homeOf(root)}/.spare.json`;

/** What the spare was made from: each ignored file or folder it has, with how it looked then. */
type Note = { readonly files: Readonly<Record<string, string>> };

/** One machine's repositories. */
export class Repositories {
	readonly #env: ExecutionEnv;

	constructor(env: ExecutionEnv) {
		this.#env = env;
	}

	/** The repository holding `folder`; `undefined` for none, one without a commit, and one without a main folder. */
	async find(folder: string, context: Context): Promise<Repo | undefined> {
		const asked = await this.#git(
			folder,
			[
				"rev-parse",
				"--path-format=absolute",
				"--git-common-dir",
				"--show-toplevel",
				"--show-prefix",
				"--verify",
				"HEAD^{commit}",
			],
			context,
		);
		if (asked.code !== 0) return undefined;
		const [common = "", top = "", prefix = ""] = asked.out.split("\n");
		if (!common.endsWith("/.git") || top === "") return undefined;
		const root = above(common);
		return { root, below: prefix.replace(/\/$/, ""), linked: top !== root };
	}

	/** The branch the main folder is on; `undefined` while it is on none. */
	async branch(root: string, context: Context): Promise<string | undefined> {
		const asked = await this.#git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"], context);
		return asked.code === 0 ? asked.out.trim() : undefined;
	}

	/** Makes the spare worktree, or brings it up to date. */
	async prepare(root: string, context: Context): Promise<void> {
		const spare = spareOf(root);
		const files = await this.#ignored(root, context);
		if (!(await this.exists(spare, context))) {
			const making = `${homeOf(root)}/.making`;
			await this.#bin(root, making, context);
			await this.#must(root, ["worktree", "prune"], context);
			await this.#must(root, ["worktree", "add", "--quiet", "--detach", making, "HEAD"], context, SLOW);
			await this.#clone(root, making, Object.keys(files), context);
			await this.#write(noteOf(root), { files }, context);
			await this.#must(root, ["worktree", "move", making, spare], context);
			return;
		}
		await this.#fresh(root, spare, files, context);
		const head = (await this.#must(root, ["rev-parse", "HEAD"], context)).trim();
		await this.#must(spare, ["checkout", "--quiet", "--detach", head], context, SLOW);
		await this.#write(noteOf(root), { files }, context);
	}

	/** A worktree at `path` on the new `branch`, from what the main folder has committed. The spare, when there is one. */
	async make(root: string, path: string, branch: string, context: Context): Promise<void> {
		const files = await this.#ignored(root, context);
		const head = (await this.#must(root, ["rev-parse", "HEAD"], context)).trim();
		const spare = spareOf(root);
		if (await this.exists(spare, context)) {
			try {
				await this.#must(root, ["worktree", "move", spare, path], context);
				await this.#must(path, ["checkout", "--quiet", "-b", branch, head], context, SLOW);
				await this.#fresh(root, path, files, context);
				return;
			} catch (error) {
				// What is wrong with the spare is no reason to go without a worktree.
				await this.#bin(root, spare, context);
				await this.#bin(root, path, context);
				await this.#git(root, ["worktree", "prune"], context);
				await this.#git(root, ["branch", "-D", branch], context);
				if (context.abortSignal?.aborted) throw error;
			}
		}
		await this.#must(root, ["worktree", "prune"], context);
		await this.#must(root, ["worktree", "add", "--quiet", "-b", branch, path, head], context, SLOW);
		await this.#clone(root, path, Object.keys(files), context);
	}

	/** Puts the worktree `path` back where it was: on its branch if that is still there, else on a new one. */
	async restore(root: string, path: string, branch: string, context: Context): Promise<void> {
		const kept = await this.#git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], context);
		if (kept.code !== 0) return this.make(root, path, branch, context);
		await this.#must(root, ["worktree", "prune"], context);
		await this.#must(root, ["worktree", "add", "--quiet", path, branch], context, SLOW);
		await this.#clone(root, path, Object.keys(await this.#ignored(root, context)), context);
	}

	/** The files in the checkout at `path` that are changed and not committed. */
	async changed(path: string, context: Context): Promise<string[]> {
		return names(
			await this.#must(path, ["--no-optional-locks", "status", "--porcelain", "-z", "--no-renames"], context),
		).map((line) => line.slice(3));
	}

	/**
	 * Moves what isn't committed of `files`, named from `folder` in the main folder, into the worktree at `path`. All of it
	 * or none: it is taken out of the main folder only once it is in the worktree, and only if it is still the same there.
	 */
	async take(root: string, folder: string, path: string, files: readonly string[], context: Context): Promise<Taken> {
		const kept = `${homeOf(root)}/.taking-${crypto.randomUUID()}`;
		const patch = `${kept}.patch`;
		// An index of its own: the main folder's stays as whoever works there left it.
		const env = { GIT_INDEX_FILE: `${kept}.index`, GIT_LITERAL_PATHSPECS: "1" };
		const must = (...args: string[]) => this.#must(folder, args, context, SLOW, env);
		try {
			await must("read-tree", "HEAD");
			await must("add", "--all", "--", ...files);
			const taken = names(await must("diff-index", "--cached", "--name-only", "--no-renames", "-z", "HEAD"));
			if (taken.length === 0) throw new ProgramError(`Nothing is changed in ${files.join(", ")}.`);
			await must(
				...["diff-index", "--cached", "--patch", "--binary", "--full-index", "--no-renames", "--no-ext-diff"],
				...["--no-textconv", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", `--output=${patch}`, "HEAD"],
			);
			const apply = ["apply", "--whitespace=nowarn"];
			await this.#must(path, [...apply, patch], context, SLOW);
			const away = (await this.#git(root, [...apply, "--reverse", patch], context, SLOW)).code === 0;
			// What was staged of them there too.
			if (away)
				await this.#git(root, ["reset", "--quiet", "--", ...taken], context, QUICK, { GIT_LITERAL_PATHSPECS: "1" });
			return { files: taken, away };
		} finally {
			await this.#run(["rm", "-f", patch, env.GIT_INDEX_FILE], root, context, QUICK);
		}
	}

	/**
	 * How the worktree at `path` stands against `base`. Its commits may be there in another form, rebased or made one: when
	 * a newer commit of the base has the very same files, nothing is ahead.
	 */
	async standing(path: string, base: string, context: Context): Promise<Standing> {
		const bases = await this.#bases(path, base, context);
		const count = async (...range: string[]) =>
			Number((await this.#must(path, ["rev-list", "--count", ...range], context)).trim());
		const [changed, ahead, behind] = await Promise.all([
			this.changed(path, context),
			count("HEAD", "--not", ...bases),
			count(...bases, "--not", "HEAD"),
		]);
		if (ahead > 0 && behind > 0) {
			const [own, there] = await Promise.all([
				this.#must(path, ["rev-parse", "HEAD^{tree}"], context),
				this.#must(path, ["log", "--format=%T", ...bases, "--not", "HEAD"], context),
			]);
			const since = there.trim().split("\n").indexOf(own.trim());
			if (since !== -1) return { dirty: changed.length, ahead: 0, behind: since };
		}
		return { dirty: changed.length, ahead, behind };
	}

	/**
	 * Puts the worktree's commits on top of the newest `base`: those after commit `after`, when what came before is on
	 * the base in another form. A conflict changes nothing and names its files.
	 */
	async update(path: string, base: string, context: Context, after?: string): Promise<Updated> {
		const remote = await this.shared(path, context);
		if (remote) await this.#must(path, ["fetch", "--quiet", "origin"], context, SLOW);
		const [onto = base] = (await this.#bases(path, base, context)).toReversed();
		const done = await this.#git(
			path,
			["rebase", "--quiet", ...(after === undefined ? [onto] : ["--onto", onto, after])],
			context,
			SLOW,
		);
		if (done.code === 0) return { kind: "updated" };
		const files = names((await this.#git(path, ["diff", "--name-only", "--diff-filter=U", "-z"], context)).out);
		await this.#git(path, ["rebase", "--abort"], context);
		if (files.length === 0) throw said(done);
		return { kind: "conflict", files };
	}

	/**
	 * Puts the worktree's commits on `base`: on the newest one, pushed when the repository has an `origin`, and into the
	 * main folder. Never forced: a push that lost a race is brought up to date and tried once more.
	 */
	async land(root: string, path: string, base: string, context: Context): Promise<Landed> {
		const remote = await this.shared(path, context);
		for (let again = true; ; again = false) {
			const updated = await this.update(path, base, context);
			if (updated.kind === "conflict") return updated;
			const { ahead: commits } = await this.standing(path, base, context);
			if (!remote) {
				const refused = await this.#forward(root, path, base, context);
				if (refused !== undefined) throw refused;
				return { kind: "landed", commits, pushed: false, local: true };
			}
			const pushed = await this.#git(path, ["push", "--quiet", "origin", `HEAD:refs/heads/${base}`], context, SLOW);
			if (pushed.code === 0) {
				await this.#git(path, ["fetch", "--quiet", "origin"], context, SLOW);
				const refused = await this.#forward(root, path, base, context);
				return { kind: "landed", commits, pushed: true, local: refused === undefined };
			}
			if (!again || !/rejected|fetch first|non-fast-forward/.test(pushed.err)) throw said(pushed);
		}
	}

	/**
	 * Puts the worktree's commits on its own `branch` of the server. Forced only over commits that were this branch's
	 * before a rebase; `false`, and nothing pushed, when someone else's are there.
	 */
	async publish(path: string, branch: string, context: Context): Promise<boolean> {
		await this.#must(path, ["fetch", "--quiet", "origin"], context, SLOW);
		const ref = `refs/heads/${branch}`;
		const listed = await this.#must(path, ["ls-remote", "origin", ref], context, SLOW);
		const there = listed.split(/\s/)[0] ?? "";
		const push = (...how: string[]) =>
			this.#must(path, ["push", "--quiet", ...how, "origin", `HEAD:${ref}`], context, SLOW);
		if (there === "" || (await this.holds(path, there, context))) await push();
		else {
			const own = await this.#must(path, ["reflog", "show", "--format=%H", ref], context);
			if (!own.split("\n").includes(there)) return false;
			await push(`--force-with-lease=${ref}:${there}`);
		}
		return true;
	}

	/** The commit the checkout at `path` is on. */
	async head(path: string, context: Context): Promise<string> {
		return (await this.#must(path, ["rev-parse", "HEAD"], context)).trim();
	}

	/** Whether anything was committed on `branch` since it was made, wherever that is now: the branch's own history says it. */
	async worked(path: string, branch: string, context: Context): Promise<boolean> {
		const log = await this.#git(path, ["reflog", "show", "--format=%gs", `refs/heads/${branch}`], context);
		return log.code === 0 && /^(commit|cherry-pick|merge)\b/m.test(log.out);
	}

	/** Whether the worktree's commit has `commit` in it. */
	async holds(path: string, commit: string, context: Context): Promise<boolean> {
		return (await this.#git(path, ["merge-base", "--is-ancestor", commit, "HEAD"], context)).code === 0;
	}

	/** How many of the worktree's commits neither the base nor `commit`, the last one its `branch` has shared, holds. */
	async unsent(path: string, base: string, branch: string, commit: string, context: Context): Promise<number> {
		const known = async () => (await this.#git(path, ["cat-file", "-e", commit], context)).code === 0;
		if (!(await known()))
			await this.#git(path, ["fetch", "--quiet", "origin", `refs/heads/${branch}`], context, SLOW);
		const but = [...(await this.#bases(path, base, context)), ...((await known()) ? [commit] : [])];
		return Number((await this.#must(path, ["rev-list", "--count", "HEAD", "--not", ...but], context)).trim());
	}

	/** What the worktree's commits say that the base's newest lacks, oldest first. */
	async messages(path: string, base: string, context: Context): Promise<Said[]> {
		const [from = base] = (await this.#bases(path, base, context)).toReversed();
		const listed = await this.#must(
			path,
			["log", "--reverse", "--no-merges", "--format=%s%x00%b%x01", `${from}..HEAD`],
			context,
		);
		return listed
			.split("\x01")
			.map((one) => one.trim())
			.filter((one) => one !== "")
			.map((one) => {
				const [subject = "", body = ""] = one.split("\0");
				return { subject, body: body.trim() };
			});
	}

	/** Where the repository's `origin` is, as written and as git reads it; none without one. */
	async origins(path: string, context: Context): Promise<string[]> {
		const asked = await Promise.all([
			this.#git(path, ["config", "--get", "remote.origin.url"], context),
			this.#git(path, ["remote", "get-url", "origin"], context),
		]);
		return asked.filter(({ code }) => code === 0).map(({ out }) => out.trim());
	}

	/** Moves the main folder's `base` on to the server's newest; whether it is there now. */
	async follow(root: string, path: string, base: string, context: Context): Promise<boolean> {
		await this.#must(path, ["fetch", "--quiet", "origin"], context, SLOW);
		return (await this.#forward(root, path, base, context, `refs/remotes/origin/${base}`)) === undefined;
	}

	/** Takes the worktree away with its branch, whatever is in it. */
	async remove(root: string, path: string, branch: string, context: Context): Promise<void> {
		await this.#bin(root, path, context);
		await this.#must(root, ["worktree", "prune"], context);
		await this.#git(root, ["branch", "-D", branch], context);
	}

	/** Takes the spare away. */
	async spend(root: string, context: Context): Promise<void> {
		await this.#bin(root, spareOf(root), context);
		await this.#git(root, ["worktree", "prune"], context);
	}

	/** Deletes what was taken away: a folder of dependencies takes seconds, so nobody waits for it. */
	async empty(root: string, context: Context): Promise<void> {
		const home = homeOf(root);
		const listed = await this.#env.listDir(home, context);
		if (!listed.ok) return;
		const old = listed.value.filter(({ name }) => name.startsWith(".bin-")).map(({ name }) => `${home}/${name}`);
		if (old.length > 0) await this.#run(["rm", "-rf", ...old], home, context, SLOW);
	}

	async exists(path: string, context: Context): Promise<boolean> {
		const found = await this.#env.exists(path, context);
		return found.ok && found.value;
	}

	/** Moves `path` out of the way, to be deleted later (`empty`). */
	async #bin(root: string, path: string, context: Context): Promise<void> {
		if (!(await this.exists(path, context))) return;
		const moved = await this.#env.renameFile(path, `${homeOf(root)}/.bin-${crypto.randomUUID()}`, context);
		if (!moved.ok) throw new ProgramError(moved.error.message);
	}

	/** The refs that stand for `base`: this machine's and, when it is shared, the server's, last. */
	async #bases(path: string, base: string, context: Context): Promise<string[]> {
		const refs = [`refs/heads/${base}`, `refs/remotes/origin/${base}`];
		const there = await Promise.all(
			refs.map(
				async (ref) => (await this.#git(path, ["rev-parse", "--verify", "--quiet", ref], context)).code === 0,
			),
		);
		const found = refs.filter((_, at) => there[at]);
		if (found.length === 0) throw new ProgramError(`The branch ${base} is gone.`);
		return found;
	}

	/**
	 * Brings the main folder up to what `origin` has of its branch, and answers whether it did. Left as it is with anything
	 * uncommitted, or with commits that aren't pushed.
	 */
	async freshen(root: string, context: Context): Promise<boolean> {
		const branch = await this.branch(root, context);
		if (branch === undefined || !(await this.shared(root, context))) return false;
		const theirs = `refs/remotes/origin/${branch}`;
		const from = ["fetch", "--quiet", "origin", `+refs/heads/${branch}:${theirs}`];
		if ((await this.#git(root, from, context, START)).code !== 0) return false;
		// A file git doesn't know is no hindrance: it is never written over.
		const changed = ["--no-optional-locks", "status", "--porcelain", "--untracked-files=no"];
		if ((await this.#must(root, changed, context)).trim() !== "") return false;
		return (await this.#git(root, ["merge", "--quiet", "--ff-only", theirs], context, SLOW)).code === 0;
	}

	/** Whether the repository has a server it is pushed to. */
	async shared(path: string, context: Context): Promise<boolean> {
		return (await this.#git(path, ["remote", "get-url", "origin"], context)).code === 0;
	}

	/** Moves this machine's `base` on to the worktree's commit, with the folder it is checked out in; why it didn't. */
	async #forward(
		root: string,
		path: string,
		base: string,
		context: Context,
		commit = "HEAD",
	): Promise<ProgramError | undefined> {
		const to = (await this.#must(path, ["rev-parse", commit], context)).trim();
		const listed = await this.#must(root, ["worktree", "list", "--porcelain"], context);
		const on = listed.split("\n\n").find((one) => one.split("\n").includes(`branch refs/heads/${base}`));
		const folder = on === undefined ? undefined : /^worktree (.+)$/m.exec(on)?.[1];
		const done =
			folder === undefined
				? await this.#git(root, ["fetch", "--quiet", ".", `${to}:refs/heads/${base}`], context)
				: await this.#git(folder, ["merge", "--quiet", "--ff-only", to], context, SLOW);
		return done.code === 0 ? undefined : said(done);
	}

	/** What git ignores in the main folder and a checkout therefore lacks, with how each looks now. */
	async #ignored(root: string, context: Context): Promise<Record<string, string>> {
		const listed = await this.#must(
			root,
			["ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"],
			context,
		);
		const files: Record<string, string> = {};
		await Promise.all(
			topmost(listed.split("\0")).map(async (file) => {
				files[file] = await this.#look(`${root}/${file}`, context);
			}),
		);
		return files;
	}

	async #look(path: string, context: Context): Promise<string> {
		const dates = await Promise.all(
			[path, ...TELLING.map((name) => `${path}/${name}`)].map(async (file) => {
				const info = await this.#env.fileInfo(file, context);
				return info.ok ? `${info.value.mtimeMs}:${info.value.kind === "file" ? info.value.size : ""}` : "";
			}),
		);
		return dates.join(" ").trimEnd();
	}

	/** Brings the ignored files of the spare, now at `path`, to what the main folder has. */
	async #fresh(root: string, path: string, now: Readonly<Record<string, string>>, context: Context): Promise<void> {
		const read = await this.#env.readTextFile(noteOf(root), context);
		const { files: then } = read.ok ? (JSON.parse(read.value) as Note) : { files: {} };
		const old = Object.keys(then).filter((file) => then[file] !== now[file]);
		for (const file of old) await this.#bin(root, `${path}/${file}`, context);
		await this.#clone(
			root,
			path,
			Object.keys(now).filter((file) => then[file] !== now[file]),
			context,
		);
	}

	async #clone(root: string, to: string, files: readonly string[], context: Context): Promise<void> {
		// Only what isn't there: a checkout of another commit may have the file itself.
		const missing = await Promise.all(files.map(async (file) => !(await this.exists(`${to}/${file}`, context))));
		const pairs = files.filter((_, at) => missing[at]).flatMap((file) => [`${root}/${file}`, `${to}/${file}`]);
		if (pairs.length === 0) return;
		const done = await this.#run(["/bin/sh", "-c", CLONE, "sh", ...pairs], root, context, SLOW);
		if (done.code !== 0) throw said(done);
	}

	async #write(path: string, note: Note, context: Context): Promise<void> {
		const done = await this.#env.writeFile(path, JSON.stringify(note), context);
		if (!done.ok) throw new ProgramError(done.error.message);
	}

	async #must(
		cwd: string,
		args: readonly string[],
		context: Context,
		timeout = QUICK,
		more: Readonly<Record<string, string>> = {},
	): Promise<string> {
		const done = await this.#git(cwd, args, context, timeout, more);
		if (done.code !== 0) throw said(done);
		return done.out;
	}

	/** `more`: settings of its own for this one. */
	#git(
		cwd: string,
		args: readonly string[],
		context: Context,
		timeout = QUICK,
		more: Readonly<Record<string, string>> = {},
	): Promise<Out> {
		return this.#run(["git", "-c", "core.quotepath=off", ...args], cwd, context, timeout, more);
	}

	#run(
		argv: readonly string[],
		cwd: string,
		context: Context,
		timeout: number,
		more: Readonly<Record<string, string>> = {},
	): Promise<Out> {
		return run(this.#env, argv, { cwd, timeout, env: { ...ENV, ...more } }, context);
	}
}

/** The ignored entries worth having, none inside another: no logs, no Finder files, and no other tool's worktrees. */
export function topmost(listed: readonly string[]): string[] {
	const files = listed
		.map((file) => file.replace(/\/$/, ""))
		.filter((file) => file !== "" && last(file) !== ".DS_Store" && !file.endsWith(".log"))
		.filter((file) => !file.split("/").some((part) => part === "worktrees" || part === ".worktrees"));
	const all = new Set(files);
	return files.filter((file) => {
		for (let up = file.lastIndexOf("/"); up > 0; up = file.lastIndexOf("/", up - 1))
			if (all.has(file.slice(0, up))) return false;
		return true;
	});
}

/** Git's own words, without its prefixes and hints. */
/** What git, ssh and gh say when the server can't be reached: nothing is wrong with the work. */
export const OFFLINE =
	/could not resolve (host|proxy)|(failed|couldn't|could not) (to )?connect to|connection (timed out|refused)|operation timed out|network is (down|unreachable)|error connecting to/i;

function said({ err, out }: Out): ProgramError {
	const lines = `${err}\n${out}`.split("\n").map((line) => line.trim());
	const words =
		lines.find((line) => OFFLINE.test(line)) ??
		lines.find((line) => /^(fatal|error|remote): /.test(line)) ??
		lines.find((line) => line !== "");
	return new ProgramError((words ?? "Git failed.").replace(/^(fatal|error|remote): /, ""));
}
