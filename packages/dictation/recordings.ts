// What is being said, kept on the machine's disk as it comes in, so nothing is lost where a phone drops the page: each
// piece a file, in a folder for each recording, in one for each person. A long one is written down while it goes on; at
// its end only the last of it is left to do. All of it goes once its words are in a message, or after two days. What is to
// be sent from here has its order beside it (`outbox.ts`), and leaves a mark, as a page may ask for it again.
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BACKGROUND_CONTEXT, reportError } from "@earendil-works/pi-roam/v1";
import { type Hearing, SetupError } from "./hearing.ts";
import type { Left, Written } from "./route.ts";
import { cutOf, RATE } from "./sound.ts";

/** This much unheard is written down while more is said: longer would be waited for, shorter costs words at the cuts. */
const AHEAD = 24 * RATE;
/** The model takes 35 seconds at once. */
const LONGEST = 30 * RATE;
/** A cut is looked for in the last of it. */
const NEAR = 12 * RATE;
/** So many pieces later it is looked whether there is enough. */
const LOOK = 3;
const KEPT = 48 * 60 * 60_000;
/** Pieces come every few seconds: none for this long, nobody records any more. */
const QUIET = 20_000;
const TEXT = "text";
const PLACE = "place";
/** Beside the sound of one that is sent from here. */
export const ORDER = "order";
/** All that is left of one that was. */
const SENT = "sent";
/** `<part>-<n>`: a part is one go of the browser's recorder, whose pieces make a file together. */
const PIECE = /^(\d+)-(\d+)$/;

type Ears = Pick<Hearing, "open" | "write" | "warm">;

type Job = {
	/** Written down so far, and where that ends. */
	readonly text: string[];
	part: number;
	seconds: number;
	running: Promise<void> | undefined;
	ended: boolean;
	result: Written | undefined;
};

export class Recordings {
	readonly #root: string;
	readonly #hearing: Ears;
	readonly #jobs = new Map<string, Job>();
	/** Another one may be at the same recording for a moment, as the plugin is loaded anew. */
	readonly #sound = `sound-${crypto.randomUUID()}`;

	constructor(root: string, hearing: Ears) {
		this.#root = root;
		this.#hearing = hearing;
	}

	/** Keeps a piece; the same one again changes nothing. */
	async put(person: string, id: string, part: number, n: number, place: string, bytes: Uint8Array): Promise<void> {
		const folder = join(this.#root, person, id);
		if (await this.isSent(person, id)) return;
		if (part === 0 && n === 0) {
			await this.begin(person, id, place);
			void this.#tidy();
			// The press asked for the model already (`ready`); this is for one whose asking was lost. What is missing is said at the end.
			void this.#hearing.warm(BACKGROUND_CONTEXT).catch(() => {});
		}
		const to = join(folder, `${part}-${n}`);
		// Whole or not at all, as it is read while more come.
		const by = `${to}.${crypto.randomUUID()}`;
		await writeFile(by, bytes, { mode: 0o600 });
		await rename(by, to);
		// Not at each: all of a part is opened every time.
		if (n % LOOK === LOOK - 1) this.#go(folder);
	}

	/** Has room for what is said at `place`. */
	async begin(person: string, id: string, place: string): Promise<void> {
		const folder = join(this.#root, person, id);
		await mkdir(folder, { recursive: true, mode: 0o700 });
		await writeFile(join(folder, PLACE), place, { mode: 0o600 });
	}

	/** How many pieces of it are here. */
	async pieces(person: string, id: string): Promise<number> {
		return (await piecesOf(join(this.#root, person, id)).catch(() => [])).length;
	}

	/** Its message is in its conversation: of what was said nothing stays. */
	async sent(person: string, id: string): Promise<void> {
		const folder = join(this.#root, person, id);
		await writeFile(join(folder, SENT), "", { mode: 0o600 });
		this.#jobs.delete(folder);
		for (const name of await readdir(folder)) if (name !== SENT) await rm(join(folder, name), { force: true });
	}

	async isSent(person: string, id: string): Promise<boolean> {
		return exists(join(this.#root, person, id, SENT));
	}

	/** Waits up to `patience` for what was said; asked again it goes on waiting, or says the same. */
	async finish(person: string, id: string, patience: number): Promise<Written> {
		const folder = join(this.#root, person, id);
		const known = await readFile(join(folder, TEXT), "utf8").catch(() => undefined);
		if (known !== undefined) return { kind: "written", text: known };
		if (!(await exists(folder))) return { kind: "failed", why: "gone" };
		const job = this.#job(folder);
		job.ended = true;
		// Asked again after it failed, it is tried again.
		job.result = undefined;
		this.#go(folder);
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<void>((done) => {
			timer = setTimeout(done, patience);
		});
		const all = async () => {
			while (job.result === undefined && job.running !== undefined) await job.running;
		};
		await Promise.race([all(), late]);
		clearTimeout(timer);
		return job.result ?? { kind: "working" };
	}

	async drop(person: string, id: string): Promise<void> {
		const folder = join(this.#root, person, id);
		this.#jobs.delete(folder);
		await rm(folder, { recursive: true, force: true });
	}

	/** The latest thing `person` said at `place` that nobody finished and nobody is saying now. */
	async left(person: string, place: string): Promise<Left> {
		const all = join(this.#root, person);
		let found: { id: string; at: number; from: number } | undefined;
		for (const id of await readdir(all).catch(() => [])) {
			const folder = join(all, id);
			if ((await readFile(join(folder, PLACE), "utf8").catch(() => undefined)) !== place) continue;
			// Told of by itself, on its way or back.
			if (await exists(join(folder, ORDER))) continue;
			const last = (await piecesOf(folder)).at(-1);
			if (last === undefined) continue;
			const at = (await stat(join(folder, last.name)).catch(() => undefined))?.mtimeMs ?? Date.now();
			if (Date.now() - at < QUIET || (found !== undefined && found.at > at)) continue;
			found = { id, at, from: (await stat(join(folder, PLACE))).birthtimeMs };
		}
		return found === undefined ? null : { id: found.id, seconds: Math.max(1, (found.at - found.from) / 1000) };
	}

	#job(folder: string): Job {
		let job = this.#jobs.get(folder);
		if (job === undefined) {
			job = {
				text: [],
				part: 0,
				seconds: 0,
				running: undefined,
				ended: false,
				result: undefined,
			};
			this.#jobs.set(folder, job);
		}
		return job;
	}

	/** Writes down what can be; what comes in meanwhile is looked at after. */
	#go(folder: string): void {
		const job = this.#job(folder);
		if (job.running !== undefined || job.result !== undefined) return;
		job.running = this.#hear(folder, job)
			.catch((error) => {
				// Gone meanwhile: nobody wants it any more.
				if (this.#jobs.get(folder) !== job) return;
				if (!(error instanceof SetupError)) reportError("dictation: not written down", error, BACKGROUND_CONTEXT);
				if (!job.ended) return;
				job.result =
					error instanceof SetupError
						? { kind: "failed", why: "setup", missing: error.missing }
						: { kind: "failed", why: "broken" };
			})
			.finally(() => {
				job.running = undefined;
				if (job.ended && job.result === undefined && this.#jobs.get(folder) === job) this.#go(folder);
			});
	}

	async #hear(folder: string, job: Job): Promise<void> {
		for (;;) {
			const { ended } = job;
			const pieces = await piecesOf(folder);
			const latest = pieces.at(-1)?.part ?? -1;
			if (job.part > latest) {
				if (!ended) return;
				const text = job.text.filter((each) => each !== "").join(" ");
				await writeFile(join(folder, TEXT), text, { mode: 0o600 });
				job.result = { kind: "written", text };
				return;
			}
			const closed = ended || job.part < latest;
			const mine = pieces.filter(({ part }) => part === job.part);
			const sound = join(folder, this.#sound);
			await writeFile(sound, Buffer.concat(await Promise.all(mine.map(({ name }) => readFile(join(folder, name))))));
			const samples = await this.#hearing.open(sound, job.seconds, BACKGROUND_CONTEXT);
			if (!closed && samples.length < AHEAD) return;
			const last = closed && samples.length <= LONGEST;
			const cut = last ? samples.length : cutOf(samples.subarray(0, LONGEST), NEAR);
			// Less than a tenth of a second says nothing.
			if (cut > RATE / 10) job.text.push(await this.#hearing.write(samples.subarray(0, cut), BACKGROUND_CONTEXT));
			if (last) {
				job.part++;
				job.seconds = 0;
			} else job.seconds += cut / RATE;
		}
	}

	async #tidy(): Promise<void> {
		for (const person of await readdir(this.#root).catch(() => []))
			for (const id of await readdir(join(this.#root, person)).catch(() => [])) {
				const folder = join(this.#root, person, id);
				const { mtimeMs } = (await stat(folder).catch(() => undefined)) ?? { mtimeMs: Date.now() };
				if (Date.now() - mtimeMs > KEPT) await this.drop(person, id).catch(() => {});
			}
	}
}

const exists = async (path: string) => (await stat(path).catch(() => undefined)) !== undefined;

async function piecesOf(folder: string) {
	return (await readdir(folder))
		.flatMap((name) => {
			const [, part, n] = PIECE.exec(name) ?? [];
			return part === undefined || n === undefined ? [] : [{ name, part: Number(part), n: Number(n) }];
		})
		.sort((a, b) => a.part - b.part || a.n - b.n);
}
