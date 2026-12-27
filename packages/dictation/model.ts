// The model that writes down what is said: Cohere Transcribe 2, run by llama.cpp's server on the machine Pi runs on. The
// server listens on a file only this machine's user reaches, never on the network. It lets go of its memory when nobody
// has spoken for a while and takes it again by itself. It isn't Pi's child: a Pi started anew finds it and goes on.
import { createHash } from "node:crypto";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as rest } from "node:timers/promises";
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { wavOf } from "./sound.ts";

/** Nobody spoke for so long: 2.2 GB are the Mac's again, and the next one waits some seconds, mostly while speaking. */
const IDLE_S = 10 * 60;
/** From a cold disk on a busy machine. */
const START_MS = 2 * 60_000;
const ANSWER_MS = 5 * 60_000;
/** "Um" and words begun twice are left out, and the language is found out, also where it changes. */
const HOW = "<|clean|><|unklang|>";

export type Files = { readonly server: string; readonly text: string; readonly sound: string };
type Answer = { readonly status: number; readonly body: string };

/** The server didn't take it, and wouldn't after a new start. */
class Refused extends Error {}

export class Model {
	readonly #env: ExecutionEnv;
	readonly #folder: string;
	#starting: Promise<string> | undefined;

	/** `folder`: where the server's socket lies; its path has to stay under 104 letters. */
	constructor(env: ExecutionEnv, folder: string = tmpdir()) {
		this.#env = env;
		this.#folder = folder;
	}

	/** The words in up to 30 seconds of `samples`. A server that is gone or broken is started anew, once. */
	async say(files: Files, samples: Int16Array, context: Context): Promise<string> {
		const sound = Buffer.from(wavOf(samples)).toString("base64");
		const body = JSON.stringify({
			messages: [
				{ role: "system", content: HOW },
				{ role: "user", content: [{ type: "input_audio", input_audio: { data: sound, format: "wav" } }] },
			],
			temperature: 0,
			max_tokens: 1000,
		});
		const say = async () => {
			const { status, body: said } = await ask(await this.#up(files, context), "/v1/chat/completions", body);
			if (status >= 400 && status < 500) throw new Refused(`dictation: the model refused: ${said.slice(0, 500)}`);
			if (status !== 200) throw new Error(`dictation: the model failed: ${said.slice(0, 500)}`);
			const { choices } = JSON.parse(said) as { choices: readonly { message: { content: string | null } }[] };
			return (choices[0]?.message.content ?? "").replaceAll(/\s+/g, " ").trim();
		};
		try {
			return await say();
		} catch (error) {
			if (error instanceof Refused) throw error;
			await this.#end(files, context);
			return say();
		}
	}

	/** One start for all who ask meanwhile. */
	#up(files: Files, context: Context): Promise<string> {
		this.#starting ??= this.#start(files, context).finally(() => {
			this.#starting = undefined;
		});
		return this.#starting;
	}

	async #start(files: Files, context: Context): Promise<string> {
		const { socket, argv } = this.#command(files);
		const log = `${socket}.log`;
		let pid: number | undefined;
		if ((await health(socket)) === undefined) {
			// One that was killed leaves its socket, and the next can't listen there.
			await this.#env.remove(socket, { force: true }, context);
			let out = "";
			const begun = await this.#env.exec(
				["/bin/sh", "-c", '"$@" >"$0" 2>&1 </dev/null & echo $!', log, ...argv],
				{
					onOutput: (text) => {
						out += text;
					},
				},
				context,
			);
			if (!begun.ok) throw begun.error;
			pid = Number(out);
		}
		for (const until = Date.now() + START_MS; Date.now() < until; await rest(100)) {
			if ((await health(socket)) === 200) return socket;
			if (pid !== undefined && !lives(pid)) break;
		}
		const said = await this.#env.readTextFile(log, context);
		throw new Error(`dictation: llama.cpp didn't start: ${said.ok ? said.value.slice(-2000) : ""}`);
	}

	async #end(files: Files, context: Context): Promise<void> {
		// Its socket is on its command line and on no other program's.
		await this.#env.exec(["/usr/bin/pkill", "-9", "-f", this.#command(files).socket], undefined, context);
	}

	#command({ server, text, sound }: Files) {
		const how = ["-m", text, "--mmproj", sound, "-np", "1", "--cache-ram", "0", "--sleep-idle-seconds", `${IDLE_S}`];
		const all = [server, ...how, "--offline", "--no-ui", "-lv", "1"];
		// Another model or another way to run it is another server.
		const name = createHash("sha256").update(all.join("\n")).digest("hex").slice(0, 8);
		const socket = join(this.#folder, `pi-dictation-${name}.sock`);
		return { socket, argv: [...all, "--host", socket] };
	}
}

const health = (socket: string): Promise<number | undefined> =>
	ask(socket, "/health").then(
		({ status }) => status,
		() => undefined,
	);

function lives(pid: number): boolean {
	try {
		return process.kill(pid, 0);
	} catch {
		return false;
	}
}

function ask(socketPath: string, path: string, body?: string): Promise<Answer> {
	return new Promise((done, fail) => {
		const headers = body === undefined ? {} : { "content-type": "application/json" };
		const method = body === undefined ? "GET" : "POST";
		const signal = AbortSignal.timeout(body === undefined ? 5000 : ANSWER_MS);
		const asked = request({ socketPath, path, method, headers, signal }, (answer) => {
			const chunks: Buffer[] = [];
			answer.on("data", (chunk: Buffer) => chunks.push(chunk));
			answer.on("error", fail);
			answer.on("end", () => done({ status: answer.statusCode ?? 0, body: Buffer.concat(chunks).toString() }));
		});
		asked.on("error", fail);
		asked.end(body);
	});
}
