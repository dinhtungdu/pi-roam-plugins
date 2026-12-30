// What Claude Code keeps of the conversations Pi had with it, so that one goes on where it was after a pause, a Stop or
// a restart, with Claude's cache of it: Claude Code's own session files, and beside them which of Pi's messages each has.
// No words in ours, only keys. A conversation Claude Code doesn't have, or has otherwise, is written down for it.
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Item } from "./conversation.ts";

/** One of Pi's messages Claude Code has: its key, and where in Claude Code's session it ends, where that is known. */
export type Known = { readonly key: string; readonly mark: string | null };

export type Session = {
	/** Claude Code's id of it. */
	readonly id: string;
	/** Pi's conversation it belongs to: another one that shares its beginning gets a copy. */
	readonly owner: string;
	readonly model: string;
	readonly known: readonly Known[];
};

/** How to go on: Claude Code's session, from one of its messages on where there is more in it, as a copy or not. */
export type Resume = {
	readonly id: string;
	readonly at?: string;
	readonly copy: boolean;
	readonly known: readonly Known[];
	/** The session it leaves behind: of no use once the new one is there. */
	readonly leaves?: Session;
	/** A file made only to begin from: of no use once it began. */
	readonly written?: string;
};

const WEEK = 7 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f-]{36}$/;

const gone = (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT";

export class Kept {
	/**
	 * Where Claude Code is started: an empty folder of its own, so no project's files or settings are there. The model is
	 * told its name, so its name says what it is.
	 */
	readonly folder: string;
	readonly #ours: string;
	readonly #theirs: string;
	/** The folder as Claude Code sees it, without links on the way. */
	#real = "";
	#tidied = false;

	constructor(
		at: string = process.env.CLAUDE_AGENT_KEPT ?? join(homedir(), ".cache", "pi-claude-agent"),
		claude: string = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"),
	) {
		this.folder = join(at, "not-where-your-tools-work");
		this.#ours = join(at, "sessions");
		this.#theirs = join(claude, "projects");
	}

	async ready(): Promise<void> {
		await mkdir(this.folder, { recursive: true, mode: 0o700 });
		await mkdir(this.#ours, { recursive: true, mode: 0o700 });
		if (this.#tidied) return;
		this.#real = await realpath(this.folder);
		this.#tidied = true;
		await this.#tidy();
	}

	/**
	 * The way to go on after `history` with `model`, or `undefined` where there is nothing yet. Without an `owner`, for a
	 * request nothing follows, every session stays as it is.
	 */
	async resume(history: readonly Item[], owner: string | undefined, model: string): Promise<Resume | undefined> {
		if (history.length === 0) return undefined;
		return (await this.#continued(history, owner, model)) ?? (await this.#written(history, model));
	}

	async #continued(history: readonly Item[], owner: string | undefined, model: string): Promise<Resume | undefined> {
		const sessions = (await this.#sessions(history[0].key)).filter(
			(one) =>
				one.model === model &&
				one.known.length >= history.length &&
				history.every(({ key }, at) => one.known[at]?.key === key),
		);
		// Its own first: that one can go on without a copy.
		sessions.sort((a, b) => Number(b.owner === owner) - Number(a.owner === owner));
		for (const session of sessions) {
			const at = session.known[history.length - 1]?.mark;
			if (at === null || at === undefined || !(await this.#has(session.id, at))) continue;
			const own = session.owner === owner;
			const known = session.known.slice(0, history.length);
			// Only after an answer is there nothing Claude Code would say to itself first.
			const rests = history.at(-1)?.role === "assistant" && known.length === session.known.length;
			if (own && rests) return { id: session.id, copy: false, known };
			return { id: session.id, at, copy: true, known, ...(own ? { leaves: session } : {}) };
		}
		return undefined;
	}

	/** Writes `history` down as a session of Claude Code's, as if it had been there. */
	async #written(history: readonly Item[], model: string): Promise<Resume> {
		const id = randomUUID();
		const records: { uuid: string }[] = [];
		const known: Known[] = [];
		for (const item of history) {
			const uuid = randomUUID();
			const message =
				item.role === "assistant"
					? {
							id: `msg_${uuid.replaceAll("-", "")}`,
							type: "message",
							role: "assistant",
							model,
							content: item.content,
							stop_reason: item.content.some(({ type }) => type === "tool_use") ? "tool_use" : "end_turn",
							stop_sequence: null,
							usage: { input_tokens: 0, output_tokens: 0 },
						}
					: { role: "user", content: item.role === "result" ? [item.content] : item.content };
			records.push({
				...{ parentUuid: records.at(-1)?.uuid ?? null, isSidechain: false, userType: "external" },
				...{ type: item.role === "assistant" ? "assistant" : "user", message, uuid },
				...{ timestamp: new Date().toISOString(), cwd: this.folder, sessionId: id, version: "2.1.351" },
			});
			known.push({ key: item.key, mark: item.role === "user" ? null : uuid });
		}
		const folder = join(this.#theirs, "pi-claude-agent");
		await mkdir(folder, { recursive: true, mode: 0o700 });
		const written = join(folder, `${id}.jsonl`);
		const text = records.map((record) => `${JSON.stringify(record)}\n`).join("");
		await writeFile(written, text, { mode: 0o600 });
		return { id, at: records.at(-1)?.uuid ?? "", copy: true, known, written };
	}

	/** Notes which of Pi's messages `session` has. */
	async note(session: Session): Promise<void> {
		const file = this.#file(session);
		if (file === undefined) return;
		// Whole or not at all: another session's worker may read it meanwhile.
		const part = `${file}.${randomUUID()}.part`;
		await writeFile(part, JSON.stringify(session), { mode: 0o600 });
		await rename(part, file);
	}

	/** Removes what was there only for `resume`, and where it `began`, the session it left behind. */
	async left(resume: Resume, began: boolean): Promise<void> {
		if (resume.written !== undefined) await rm(resume.written, { force: true });
		if (began && resume.leaves !== undefined) await this.forget(resume.leaves);
	}

	/** Removes `session`, Claude Code's files of it too. */
	async forget(session: Session): Promise<void> {
		const file = this.#file(session);
		if (file !== undefined) await rm(file, { force: true });
		if (!UUID.test(session.id)) return;
		await rm(this.#transcript(session.id), { force: true });
		// What Claude Code put beside it: pictures and long results.
		await rm(this.#transcript(session.id).slice(0, -".jsonl".length), { recursive: true, force: true });
	}

	#file({ id, known }: Session): string | undefined {
		return known[0] === undefined ? undefined : join(this.#ours, `${known[0].key}.${id}.json`);
	}

	/** Claude Code names a folder's sessions after its path, every other character than letters and digits a dash. */
	#transcript(id: string): string {
		return join(this.#theirs, this.#real.replaceAll(/[^a-zA-Z0-9]/g, "-"), `${id}.jsonl`);
	}

	async #has(id: string, mark: string): Promise<boolean> {
		if (!UUID.test(id)) return false;
		try {
			return (await readFile(this.#transcript(id), "utf8")).includes(`"uuid":"${mark}"`);
		} catch (error) {
			if (gone(error)) return false;
			throw error;
		}
	}

	async #sessions(first: string): Promise<Session[]> {
		const names = (await readdir(this.#ours)).filter(
			(name) => name.startsWith(`${first}.`) && name.endsWith(".json"),
		);
		const read = names.map(async (name) => {
			try {
				return [JSON.parse(await readFile(join(this.#ours, name), "utf8")) as Session];
			} catch (error) {
				// Removed meanwhile, or nothing of ours.
				if (gone(error) || error instanceof SyntaxError) return [];
				throw error;
			}
		});
		return (await Promise.all(read)).flat();
	}

	/** Forgets what nobody went on with for a week. */
	async #tidy(): Promise<void> {
		for (const name of await readdir(this.#ours)) {
			const file = join(this.#ours, name);
			const old = await stat(file).then(
				({ mtimeMs }) => Date.now() - mtimeMs > WEEK,
				() => false,
			);
			if (!old) continue;
			const [first = "", id = ""] = name.split(".");
			await this.forget({ id, owner: "", model: "", known: [{ key: first, mark: null }] });
			await rm(file, { force: true });
		}
	}
}
