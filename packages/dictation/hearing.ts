// What hears, on the machine Pi runs on: ffmpeg opens what a browser recorded, the model writes down what is said in it.
// Nothing leaves the machine.
import { homedir } from "node:os";
import { BACKGROUND_CONTEXT, type Context, reportError } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { type Files, Model } from "./model.ts";
import { dipIn, lengthOf, RATE, samplesOf, silent, spokenIn, wordsOf } from "./sound.ts";

/** Where programs are, also where Pi was started without a person's shell. */
const PROGRAMS = [...(process.env.PATH ?? "").split(":"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
const MODELS = process.env.DICTATION_MODELS ?? `${homedir()}/.cache/cohere-transcribe`;
/** The best the machine has, the first of these: the large one, or the small one for a machine with less memory. */
const MODEL = ["cohere-transcribe-2.0-Q8_0.gguf", "cohere-transcribe-2.0-nano-Q8_0.gguf"];

/**
 * Where the language changes, the model may leave out all that was said in one of them, but hears each in a short piece.
 * Whoever speaks says more in a second than this, in letters, whatever the language (`lengthOf`): with less, something
 * may be missing, and it is looked for in short pieces that overlap. What came of it on real speech is in the README.
 */
const SAID_A_SECOND = 12.5;
/** As long as a piece is: a short sentence, and whole words to tell it by. They overlap by half. */
const PIECE = 2.4 * RATE;
/** A piece with fewer of its words in what was written down is one that is missing there. */
const KNOWN = 0.5;
/** With as many in each piece nothing is missing: one may be cut at either end. */
const SURE = 0.6;
/** What is heard for itself says so much more, in letters, or it was no more than another spelling. */
const MORE = 6;

/** Something isn't installed: `missing`, by the name a person installs it by. */
export class SetupError extends Error {
	readonly missing: string;
	constructor(missing: string, message: string) {
		super(message);
		this.missing = missing;
	}
}

type Tools = Files & { readonly ffmpeg: string };
type Say = (samples: Int16Array) => Promise<string>;

export class Hearing {
	readonly #env: ExecutionEnv;
	readonly #model: Pick<Model, "say">;
	readonly #models: string;
	#warming: Promise<void> | undefined;

	constructor(env: ExecutionEnv, model: Pick<Model, "say"> = new Model(env), models: string = MODELS) {
		this.#env = env;
		this.#model = model;
		this.#models = models;
	}

	/** What isn't installed and has to be, if anything. */
	async missing(context: Context): Promise<string | null> {
		return this.#tools(context).then(
			() => null,
			(error) => {
				if (error instanceof SetupError) return error.missing;
				throw error;
			},
		);
	}

	/** Has the model in memory by the time somebody waits for it; once for all who ask meanwhile. */
	warm(context: Context): Promise<void> {
		this.#warming ??= this.#tools(context)
			.then(async (files) => void (await this.#model.say(files, new Int16Array(RATE / 2), context)))
			.finally(() => {
				this.#warming = undefined;
			});
		return this.#warming;
	}

	/** The samples of the sound in file `from`, from `seconds` in. A recording still going on ends where it ends. */
	async open(from: string, seconds: number, context: Context): Promise<Int16Array> {
		const { ffmpeg } = await this.#tools(context);
		const to = `${from}.wav`;
		const start = seconds > 0 ? ["-ss", seconds.toFixed(3)] : [];
		await this.#run(
			[ffmpeg, "-nostdin", "-loglevel", "error", "-y", "-i", from, ...start, "-ar", "16000", "-ac", "1", to],
			context,
		);
		const read = await this.#env.readBinaryFile(to, context);
		await this.#env.remove(to, { force: true }, context);
		if (!read.ok) throw read.error;
		return samplesOf(read.value);
	}

	/** What is said in up to 30 seconds of `samples`, in whatever language. */
	async write(samples: Int16Array, context: Context): Promise<string> {
		// A microphone that is off has nothing to say, and wakes nobody. The model itself makes nothing out of noise.
		if (silent(samples)) return "";
		const files = await this.#tools(context);
		const say: Say = (some) => this.#model.say(files, some, context);
		const said = await say(samples);
		// What was heard already is not lost where a second look at it fails.
		return missed(samples, said, say).catch((error) => {
			reportError("dictation: not heard again", error, BACKGROUND_CONTEXT);
			return said;
		});
	}

	async #tools(context: Context): Promise<Tools> {
		const find = async (missing: string, places: readonly string[], names: readonly string[]) => {
			for (const name of names)
				for (const place of places) {
					const found = await this.#env.exists(`${place}/${name}`, context);
					if (place !== "" && found.ok && found.value) return `${place}/${name}`;
				}
			throw new SetupError(missing, `dictation: ${names[0]} isn't in ${places.at(-1)}`);
		};
		const ffmpeg = await find("ffmpeg", PROGRAMS, ["ffmpeg"]);
		const server = await find("llama.cpp", PROGRAMS, ["llama-server"]);
		const text = await find("Cohere Transcribe", [this.#models], MODEL);
		const sound = await find("Cohere Transcribe", [this.#models], [`mmproj-${text.slice(this.#models.length + 1)}`]);
		return { ffmpeg, server, text, sound };
	}

	async #run(argv: readonly string[], context: Context): Promise<void> {
		let out = "";
		const onOutput = (text: string) => {
			out += text;
		};
		const done = await this.#env.exec(argv, { timeout: 10 * 60_000, onOutput }, context);
		if (!done.ok) throw done.error;
		if (done.value.exitCode !== 0) throw new Error(`dictation: ${argv[0]} failed: ${out.slice(-2000)}`);
	}
}

/** `said` is what was made of `samples`; where some of it is missing there, that is heard for itself, and so is the rest. */
async function missed(samples: Int16Array, said: string, say: Say): Promise<string> {
	if (samples.length < 2 * RATE || lengthOf(said) >= SAID_A_SECOND * spokenIn(samples)) return said;
	const words = wordsOf(said);
	/** How much of what is said in pieces that begin at `starts` was written down; not of one in which nobody speaks. */
	const known = async (starts: readonly number[]) => {
		const pieces: { readonly at: number; readonly share: number }[] = [];
		for (const from of starts) {
			const heard = wordsOf(await say(samples.subarray(from, from + PIECE)));
			if (heard.length > 1) pieces.push({ at: from + PIECE / 2, share: inOrder(heard, words) / heard.length });
		}
		return pieces;
	};
	const last = Math.max(0, samples.length - PIECE);
	const starts = Array.from({ length: Math.ceil(last / PIECE) + 1 }, (_, n) => Math.min(n * PIECE, last));
	const apart = await known(starts);
	// Nobody waits for more where all of it is there.
	if (apart.every(({ share }) => share >= SURE)) return said;
	const sure = new Set(apart.flatMap(({ at, share }) => (share >= SURE ? [at - PIECE / 2] : [])));
	const between = await known(
		starts.slice(1).flatMap((from, n) => {
			const before = starts[n] as number;
			return sure.has(from) && sure.has(before) ? [] : [Math.round((from + before) / 2)];
		}),
	);
	const pieces = [...apart, ...between].sort((a, b) => a.at - b.at);
	// Cut between the last piece of one kind and the first of the other, where it is quiet: so no word is said twice.
	const cuts = pieces.flatMap(({ at, share }, n) => {
		const before = pieces[n - 1];
		const same = before === undefined || before.share >= KNOWN === share >= KNOWN;
		return same ? [] : [dipIn(samples, before.at, at)];
	});
	if (cuts.length === 0) return said;
	const parts: string[] = [];
	for (const [n, from] of [0, ...cuts].entries()) {
		const part = samples.subarray(from, cuts[n]);
		// The model takes nothing as short as a breath, and nobody says anything in it.
		if (part.length > RATE / 4) parts.push(await say(part));
	}
	const all = parts.filter((part) => part !== "").join(" ");
	return lengthOf(all) >= lengthOf(said) + MORE ? all : said;
}

/** How many of `some` are among `all`, in the same order. */
function inOrder(some: readonly string[], all: readonly string[]): number {
	let row = new Array<number>(all.length + 1).fill(0);
	for (const word of some) {
		const next = [0];
		for (const [n, other] of all.entries())
			next.push(word === other ? (row[n] as number) + 1 : Math.max(row[n + 1] as number, next[n] as number));
		row = next;
	}
	return row.at(-1) as number;
}
