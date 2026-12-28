// A browser whose microphone hears one Vietnamese sentence and then a long silence, over and over, and the speech server's
// models, those of the Pi on this Mac. Imported before Pi's test kit, which reads CHROMIUM_BIN once.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { NO_VOICE } from "./speech.ts";

const folder = mkdtempSync(join(tmpdir(), "dictation-talks-"));
const models =
	process.env.DICTATION_VOICE_MODELS ?? join(homedir(), "Library/Caches/Pi/pis/default/tung.dictation/models");
process.env.DICTATION_VOICE_MODELS = models;
export const SENTENCE = "Đổi tên cái nút trong phần cài đặt rồi chạy lại các bài kiểm tra.";
export const NO_TALK =
	NO_VOICE ||
	(!existsSync(join(import.meta.dirname, "../bin/pi-speech"))
		? "the speech server isn't built (speech/build.sh)"
		: !existsSync(join(models, "supertonic3"))
			? "no models of the speech server"
			: false);

const said = join(folder, "said.wav");
const voice = join(folder, "voice.wav");
if (process.env.PI_ROAM_BROWSER_TESTS === "1" && NO_TALK === false) {
	execFileSync("/usr/bin/say", ["-v", "Linh", "-o", said, "--data-format=LEI16@48000", SENTENCE]);
	const quiet = ["-f", "lavfi", "-t", "25", "-i", "anoisesrc=r=48000:a=0.0005"];
	const joined = "[0]adelay=700,aresample=48000[a];[a][1]concat=n=2:v=0:a=1";
	execFileSync("ffmpeg", ["-loglevel", "error", "-i", said, ...quiet, "-filter_complex", joined, voice]);
	// `speech.ts` has made CHROMIUM_BIN its own by now: the last of the same switch counts.
	const browser = join(folder, "browser");
	writeFileSync(
		browser,
		`#!/bin/sh\nexec "${process.env.CHROMIUM_BIN}" "$@" "--use-file-for-fake-audio-capture=${voice}"\n`,
	);
	chmodSync(browser, 0o755);
	process.env.CHROMIUM_BIN = browser;
}
