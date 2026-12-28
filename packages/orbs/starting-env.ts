// An orb's files for the agent's prompt while the orb is still starting: what its project says to agents (AGENTS.md, skills)
// is read in the folder the orb's copy is made from, so that the agent can begin to think. Only reads, only inside the
// project, and only until the orb is up: then its own files count, and whoever watches is told to look again. The
// agent's tools never get here before that (`worker.ts` holds them). The same on the server and a worker, so each passes its own classes.
import { posix } from "node:path";
import type { Context } from "@earendil-works/pi-roam/v1";
import type { NodeExecutionEnv, RemoteExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

type Classes = {
	readonly RemoteExecutionEnv: typeof RemoteExecutionEnv;
	readonly NodeExecutionEnv: typeof NodeExecutionEnv;
};
type Options = ConstructorParameters<typeof RemoteExecutionEnv>[0];
type Env = RemoteExecutionEnv;
type Answer<K extends keyof Env> = Env[K] extends (...args: never[]) => infer R ? R : never;

/** The orb's start: over once it is up or failed. `from`: the project's folder on the machine this runs on, `""` for none. */
export type Starting = { over: boolean; readonly up: Promise<unknown>; readonly folder: string; readonly from: string };

/** The class of such files, of the API's classes given. */
export const startingEnvOf = ({ RemoteExecutionEnv, NodeExecutionEnv }: Classes) =>
	class StartingEnv extends RemoteExecutionEnv {
		readonly #starting: Starting;
		readonly #here: NodeExecutionEnv;

		constructor(options: Options, starting: Starting) {
			super(options);
			this.#starting = starting;
			this.#here = new NodeExecutionEnv({ cwd: starting.from || "/" });
		}

		/** `path` in full; the home is the folder the project is in. */
		#full(path: string): string {
			const home = posix.dirname(this.#starting.folder);
			return posix.resolve(this.cwd, path === "~" || path.startsWith("~/") ? `${home}${path.slice(1)}` : path);
		}
		/** Reads what `path` names in the project here; what is outside it is missing, as a new orb has nothing for an agent. */
		#read<T>(path: string, read: (at: string, full: string) => Promise<T>): Promise<T> {
			const { folder, from } = this.#starting;
			const full = this.#full(path);
			// The clone has a `.git` of its own, on a branch of its own.
			const git = full === `${folder}/.git` || full.startsWith(`${folder}/.git/`);
			const inside = from !== "" && !git && (full === folder || full.startsWith(`${folder}/`));
			return read(inside ? `${from}${full.slice(folder.length)}` : "/dev/null/nothing", full);
		}

		override async absolutePath(path: string, context: Context): Answer<"absolutePath"> {
			return this.#starting.over ? super.absolutePath(path, context) : { ok: true, value: this.#full(path) };
		}
		override async joinPath(parts: string[], context: Context): Answer<"joinPath"> {
			return this.#starting.over ? super.joinPath(parts, context) : { ok: true, value: posix.join(...parts) };
		}
		override canonicalPath(path: string, context: Context): Answer<"canonicalPath"> {
			if (this.#starting.over) return super.canonicalPath(path, context);
			return this.#read(path, async (at, full) => {
				// Taken as there before it is, so that a session can be moved to it.
				if (full === this.#starting.folder) return { ok: true, value: full };
				const found = await this.#here.canonicalPath(at, context);
				return found.ok ? { ok: true, value: full } : found;
			});
		}
		override fileInfo(path: string, context: Context): Answer<"fileInfo"> {
			if (this.#starting.over) return super.fileInfo(path, context);
			return this.#read(path, async (at, full) => {
				if (full === this.#starting.folder)
					return {
						ok: true,
						value: { name: posix.basename(full), path: full, kind: "directory", size: 0, mtimeMs: 0 },
					};
				const found = await this.#here.fileInfo(at, context);
				return found.ok ? { ok: true, value: { ...found.value, path: full } } : found;
			});
		}
		override exists(path: string, context: Context): Answer<"exists"> {
			if (this.#starting.over) return super.exists(path, context);
			return this.#read(path, (at) => this.#here.exists(at, context));
		}
		override readTextFile(path: string, context: Context): Answer<"readTextFile"> {
			if (this.#starting.over) return super.readTextFile(path, context);
			return this.#read(path, (at) => this.#here.readTextFile(at, context));
		}
		override listDir(path: string, context: Context): Answer<"listDir"> {
			if (this.#starting.over) return super.listDir(path, context);
			return this.#read(path, async (at, full) => {
				const found = await this.#here.listDir(at, context);
				if (!found.ok) return found;
				return { ok: true, value: found.value.map((each) => ({ ...each, path: `${full}/${each.name}` })) };
			});
		}
		override async watch(...[targets, onChange, context]: Parameters<Env["watch"]>): Answer<"watch"> {
			if (this.#starting.over) return super.watch(targets, onChange, context);
			let stopped = false;
			let watcher: { stop(context: Context): Promise<void> } | undefined;
			void this.#starting.up.then(
				async () => {
					if (stopped) return;
					const found = await super.watch(targets, onChange, context);
					if (!found.ok) return onChange({ kind: "failed", error: found.error });
					watcher = found.value;
					if (stopped) return watcher.stop(context);
					onChange({ kind: "overflow" });
				},
				() => {},
			);
			const stop = async (ending: Context) => {
				stopped = true;
				await watcher?.stop(ending);
			};
			return { ok: true, value: { mode: "native", stop } };
		}
	};

/** The files of the machine that stands for a fresh orb: every folder named is there, and empty. */
export const freshEnvOf = (classes: Classes) =>
	class FreshEnv extends startingEnvOf(classes) {
		override async canonicalPath(path: string, context: Context): Answer<"canonicalPath"> {
			return this.absolutePath(path, context);
		}
		override async fileInfo(path: string): Answer<"fileInfo"> {
			return { ok: true, value: { name: posix.basename(path), path, kind: "directory", size: 0, mtimeMs: 0 } };
		}
		override async exists(): Answer<"exists"> {
			return { ok: true, value: true };
		}
		override async listDir(): Answer<"listDir"> {
			return { ok: true, value: [] };
		}
		override async openDirReader(): Answer<"openDirReader"> {
			return {
				ok: true,
				value: { next: async () => ({ ok: true, value: { entries: [], done: true } }), close: async () => {} },
			};
		}
		override async createDir(): Answer<"createDir"> {
			return { ok: true, value: undefined };
		}
	};
