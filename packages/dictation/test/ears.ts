// Ears of a test's own behind Pi's real server: what is recorded comes in as ever, and what is said in it is what the test
// says, when it says so. In place of ffmpeg and llama.cpp; imported before Pi's test kit, as they are looked for once.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

const folder = mkdtempSync(join(tmpdir(), "ears-"));
export const RECORDINGS = join(folder, "recordings");
const MODELS = join(folder, "models");
mkdirSync(MODELS);
process.env.DICTATION_FOLDER = RECORDINGS;
process.env.DICTATION_MODELS = MODELS;
process.env.PATH = `${folder}:${process.env.PATH}`;

const MODEL = join(MODELS, "cohere-transcribe-2.0-Q8_0.gguf");
for (const path of [MODEL, join(MODELS, "mmproj-cohere-transcribe-2.0-Q8_0.gguf")]) writeFileSync(path, "");

/** A second of something, whatever was recorded. */
const FFMPEG = `const { writeFileSync } = require("node:fs");
const samples = new Int16Array(16000).map((_, at) => 4000 * Math.sin(at / 9));
const wav = Buffer.alloc(44 + samples.byteLength);
wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(samples.byteLength, 40);
Buffer.from(samples.buffer).copy(wav, 44);
writeFileSync(process.argv.at(-1), wav);
`;
const SERVER = `const { appendFileSync, existsSync, readFileSync, writeFileSync } = require("node:fs");
const at = (name) => __dirname + "/" + name;
appendFileSync(at("pids"), process.pid + "\\n");
require("node:http").createServer((request, answer) => {
	const chunks = [];
	request.on("data", (chunk) => chunks.push(chunk)).on("end", async () => {
		if (request.url === "/health") return answer.end();
		const { messages } = JSON.parse(Buffer.concat(chunks));
		const say = (content) => answer.end(JSON.stringify({ choices: [{ message: { content } }] }));
		// Warming up, nobody says anything.
		if (messages[1].content[0].input_audio.data.length < 30000) return say("");
		while (!existsSync(at("says"))) await new Promise((done) => setTimeout(done, 20));
		const [now, ...then] = JSON.parse(readFileSync(at("says"), "utf8"));
		if (then.length > 0) writeFileSync(at("says"), JSON.stringify(then));
		say(now);
	});
}).listen(process.argv[process.argv.indexOf("--host") + 1]);
`;
for (const [name, source] of [
	["ffmpeg", FFMPEG],
	["llama-server", SERVER],
] as const) {
	writeFileSync(join(folder, `${name}.cjs`), source);
	writeFileSync(join(folder, name), `#!/bin/sh\nexec "${process.execPath}" "$0.cjs" "$@"\n`, { mode: 0o755 });
}

/** What is heard from now on, one for each recording, the last for all that come after; none: it takes its time. */
export const says = async (...words: string[]) => {
	if (words.length === 0) return rm(join(folder, "says"), { force: true });
	await writeFile(join(folder, "next"), JSON.stringify(words));
	await rename(join(folder, "next"), join(folder, "says"));
};
/** Whether the model was started. */
export const started = () => existsSync(join(folder, "pids"));
/** Whether the model is there. */
export const installed = (is: boolean) => (is ? writeFile(MODEL, "") : rm(MODEL));

after(() => {
	try {
		for (const pid of readFileSync(join(folder, "pids"), "utf8").trim().split("\n")) process.kill(Number(pid));
	} catch {
		// Nobody was heard, or it is gone.
	}
	rmSync(folder, { recursive: true, force: true });
});
