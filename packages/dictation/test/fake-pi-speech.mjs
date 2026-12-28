// A stand-in of the plugin's own speech server (`bin/pi-speech-…`): the same command line, first line, token, download
// report (three asks long, kept in the data folder) and `/voices`. `POST /die` ends it, `<data>/fail` holds what a
// download fails with. It leaves its process id in `<data>/pids`.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

const args = process.argv.slice(2);
const data = args[args.indexOf("--data") + 1];
if (args[0] !== "serve" || !args.includes("--with-parent") || process.env.VOICE_TOKEN?.length !== 64) process.exit(2);
if (Object.keys(process.env).some((name) => name.startsWith("npm_") || name === "SECRET_OF_THE_PI")) process.exit(3);
mkdirSync(data, { recursive: true });
appendFileSync(join(data, "pids"), `${process.pid}\n`);
const model = join(data, "model");
let done = existsSync(model) ? 300 : 0;
let state = done === 300 ? "ready" : "missing";
let error = null;
const VOICES = {
	engines: [
		{
			id: "supertonic",
			name: "Supertonic 3",
			streaming: false,
			sampleRate: 44100,
			voices: [{ id: "supertonic-F1", name: "Female 1" }],
			languages: [{ id: "en", name: "English" }],
			defaultLanguage: "en",
		},
	],
	default: { engine: "supertonic", voice: "supertonic-F1", language: "en" },
};
const server = createServer((request, response) => {
	const answer = (status, value) =>
		response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(value));
	if (request.url === "/health") return answer(200, { ok: true, server: "pi-speech", version: "0.2.0", api: 1 });
	if (request.headers.authorization !== `Bearer ${process.env.VOICE_TOKEN}`) return answer(401, {});
	if (request.url === "/voices") return answer(200, VOICES);
	if (request.url === "/die") process.exit(1);
	if (request.url === "/models/download" && state !== "ready") {
		state = "downloading";
		error = null;
	}
	if (request.url === "/models" && state === "downloading") {
		done += 100;
		if (existsSync(join(data, "fail"))) [state, error] = ["failed", readFileSync(join(data, "fail"), "utf8")];
		else if (done === 300) {
			writeFileSync(model, "");
			state = "ready";
		}
	}
	answer(200, { state, done, total: 300, error });
});
server.listen(0, "127.0.0.1", () => console.log(JSON.stringify({ listening: server.address().port })));
process.stdin.resume().on("end", () => process.exit(0));
