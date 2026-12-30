// What the real model hears on this machine, from sound as a browser records it: English, Vietnamese, one after the
// other, nothing out of silence and noise, five minutes in a row. macOS' `say` speaks. Skipped where it or the set-up of
// the README is missing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, it } from "node:test";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/server";
import { Hearing } from "../hearing.ts";
import { Recordings } from "../recordings.ts";
import { wordsOf } from "../sound.ts";
import { NO_VOICE } from "./speech.ts";

const options = { skip: NO_VOICE, timeout: 100_000 };
const ID = "01a2abe1-f809-4088-897c-76cbb2b6a6f1";
const ENGLISH = "Rename the button in the settings, then run the browser tests again.";
const VIETNAMESE = "Đổi tên cái nút trong phần cài đặt rồi chạy lại các bài kiểm tra.";
const folder = await mkdtemp(join(tmpdir(), "dictation-real-"));
after(() => rm(folder, { recursive: true, force: true }));
const recordings = new Recordings(join(folder, "recordings"), new Hearing(new NodeExecutionEnv({ cwd: folder })));
const ffmpeg = (...how: string[]) =>
	execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-y", ...how], { stdio: "inherit" });

function speak(name: string, voice: string, words: string): string {
	const file = join(folder, `${name}.wav`);
	execFileSync("/usr/bin/say", ["-v", voice, "-o", file, "--data-format=LEI16@16000", words]);
	return file;
}
/** What comes of `sounds`, one after the other, sent in pieces as a page does, and how long its end is waited for. */
async function heard(...sounds: readonly string[]) {
	const file = join(folder, "said.webm");
	const inputs = sounds.flatMap((sound) => ["-i", sound]);
	const all = `${sounds.map((_, n) => `[${n}]`).join("")}concat=n=${sounds.length}:v=0:a=1`;
	ffmpeg(...inputs, "-filter_complex", all, "-c:a", "libopus", "-b:a", "32k", file);
	const sound = await readFile(file);
	const piece = 12_000;
	for (let n = 0; n * piece < sound.length; n++)
		await recordings.put("ann", ID, 0, n, "here", sound.subarray(n * piece, (n + 1) * piece));
	const since = Date.now();
	for (;;) {
		const written = await recordings.finish("ann", ID, 20_000);
		if (written.kind === "working") continue;
		await recordings.drop("ann", ID);
		assert.ok(written.kind === "written", JSON.stringify(written));
		return { text: written.text, ms: Date.now() - since };
	}
}

it("writes down English, Vietnamese, and one after the other", options, async (t) => {
	const english = speak("english", "Samantha", ENGLISH);
	const vietnamese = speak("vietnamese", "Linh", VIETNAMESE);
	for (const [sounds, says] of [
		[[english], [/run the browser tests again/i]],
		[[vietnamese], [/chạy lại các bài kiểm tra/i]],
		[
			[english, vietnamese],
			[/button in the settings/i, /browser test/i, /cài đặt/i, /kiểm tra/i],
		],
	] as const) {
		const { text, ms } = await heard(...sounds);
		t.diagnostic(`${ms} ms: ${text}`);
		for (const each of says) assert.match(text, each);
	}
});

it("makes no words out of silence, hiss and hum", options, async () => {
	for (const sound of ["anullsrc=r=16000", "anoisesrc=c=pink:r=16000:a=0.05", "sine=f=100:r=16000"]) {
		const file = join(folder, "nothing.wav");
		ffmpeg("-f", "lavfi", "-i", sound, "-t", "6", file);
		assert.equal((await heard(file)).text, "", sound);
	}
});

it("writes down five minutes, all of them", options, async (t) => {
	const said = Array.from(
		{ length: 62 },
		(_, n) => `Step ${n + 100}. ${n % 2 ? "Open the settings" : "Run the tests"} and look at the result.`,
	);
	const { text, ms } = await heard(speak("long", "Samantha", said.join(" ")));
	t.diagnostic(`${ms} ms, ${wordsOf(text).length} of ${wordsOf(said.join(" ")).length} words`);
	const steps = said.filter((_, n) => text.includes(`${n + 100}`));
	assert.ok(steps.length >= 60, `${steps.length} of 62: ${text}`);
});
