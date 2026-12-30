// What is said, kept and written down: in order, once, a long one ahead of its end, each person's their own.
import assert from "node:assert/strict";
import { mkdtemp, readdir, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { SetupError } from "../hearing.ts";
import { Recordings } from "../recordings.ts";
import { cutOf, RATE, samplesOf, silent, spokenIn, wavOf, wordsOf } from "../sound.ts";

const ID = "01a2abe1-f809-4088-897c-76cbb2b6a6f1";
/** Hears each byte as a second of sound, and says the seconds. */
const hearing = () => {
	const wrote: number[] = [];
	return {
		wrote,
		open: async (from: string, seconds: number) => {
			const { readFile } = await import("node:fs/promises");
			const bytes = (await readFile(from)).subarray(Math.round(seconds));
			const samples = new Int16Array(bytes.length * RATE);
			for (let n = 0; n < bytes.length; n++) samples.fill((bytes[n] as number) * 100, n * RATE, (n + 1) * RATE);
			return samples;
		},
		warm: async () => {},
		write: async (samples: Int16Array) => {
			const said: number[] = [];
			for (let n = 0; n < samples.length; n += RATE) said.push((samples[n + RATE / 2] ?? 0) / 100);
			wrote.push(said.length);
			return said.filter((each) => each !== 0).join("");
		},
	};
};
const fresh = async (hears: ConstructorParameters<typeof Recordings>[1]) => {
	const root = await mkdtemp(join(tmpdir(), "dictation-"));
	return { root, recordings: new Recordings(root, hears) };
};
const bytes = (...each: number[]) => new Uint8Array(each);

it("writes down every part in order, whatever arrived twice", async () => {
	const { recordings, root } = await fresh(hearing());
	await recordings.put("ann", ID, 0, 0, "here", bytes(1, 2));
	await recordings.put("ann", ID, 0, 1, "here", bytes(3));
	await recordings.put("ann", ID, 0, 1, "here", bytes(3));
	await recordings.put("ann", ID, 1, 0, "here", bytes(4, 5));
	assert.deepEqual(await recordings.finish("ann", ID, 5000), { kind: "written", text: "123 45" });
	assert.deepEqual(await recordings.finish("ann", ID, 5000), { kind: "written", text: "123 45" }, "asked again");
	assert.deepEqual(await recordings.finish("bob", ID, 5000), { kind: "failed", why: "gone" });
	await recordings.drop("ann", ID);
	assert.deepEqual(await readdir(join(root, "ann")), []);
});

it("writes down a long one while it goes on, cut where nobody speaks", async () => {
	const hears = hearing();
	const { recordings } = await fresh(hears);
	// Three pieces of ten seconds, quiet for the one at 21.
	for (let n = 0; n < 3; n++) {
		const piece = Array.from({ length: 10 }, (_, at) => (n * 10 + at === 21 ? 0 : 1));
		await recordings.put("ann", ID, 0, n, "here", bytes(...piece));
	}
	const until = Date.now() + 3000;
	while (hears.wrote.length < 1 && Date.now() < until) await new Promise((done) => setTimeout(done, 10));
	assert.equal(hears.wrote[0], 22, "up to the quiet second, before its end");
	await recordings.put("ann", ID, 0, 3, "here", bytes(2));
	const written = await recordings.finish("ann", ID, 5000);
	assert.equal(written.kind === "written" && written.text.replaceAll(" ", ""), `${"1".repeat(29)}2`);
});

it("writes down a long one that waited, no more at once than the model takes", async () => {
	const hears = hearing();
	const { recordings } = await fresh(hears);
	// One piece: nothing of it was looked at before its end.
	await recordings.put("ann", ID, 0, 0, "here", new Uint8Array(100).fill(1));
	assert.equal((await recordings.finish("ann", ID, 5000)).kind, "written");
	const all = hears.wrote.reduce((sum, seconds) => sum + seconds, 0);
	assert.ok(all >= 98 && hears.wrote.every((seconds) => seconds <= 30), `${hears.wrote}`);
});

it("finds what was left at a place, once nobody says it any more", async () => {
	const { recordings, root } = await fresh(hearing());
	await recordings.put("ann", ID, 0, 0, "here", bytes(1));
	assert.equal(await recordings.left("ann", "here"), null, "still being said");
	const then = new Date(Date.now() - 60_000);
	await utimes(join(root, "ann", ID, "0-0"), then, then);
	assert.equal((await recordings.left("ann", "here"))?.id, ID);
	assert.equal(await recordings.left("ann", "there"), null);
	assert.equal(await recordings.left("bob", "here"), null);
	// Another server's start: what is on the disk is enough.
	const next = new Recordings(root, hearing());
	assert.deepEqual(await next.finish("ann", ID, 5000), { kind: "written", text: "1" });
});

it("says what is missing, and tries again when asked again", async () => {
	const works = hearing();
	let missing = true;
	const { recordings } = await fresh({
		open: works.open,
		warm: works.warm,
		write: async (samples) => {
			if (missing) throw new SetupError("ffmpeg", "no ffmpeg");
			return works.write(samples);
		},
	});
	await recordings.put("ann", ID, 0, 0, "here", bytes(7));
	assert.deepEqual(await recordings.finish("ann", ID, 5000), { kind: "failed", why: "setup", missing: "ffmpeg" });
	missing = false;
	assert.deepEqual(await recordings.finish("ann", ID, 5000), { kind: "written", text: "7" });
});

it("cuts in the quietest breath, and knows a voice from none", () => {
	const samples = new Int16Array(20 * RATE).fill(3000);
	samples.fill(10, 15 * RATE, 15.5 * RATE);
	const cut = cutOf(samples, 10 * RATE) / RATE;
	assert.ok(cut > 15 && cut < 15.5, `${cut}`);
	assert.deepEqual(samplesOf(wavOf(samples)), samples);
	assert.deepEqual(samplesOf(Buffer.from(wavOf(samples))), samples, "as a file is read");
	samples.fill(10, 0, 5 * RATE);
	assert.ok(Math.abs(spokenIn(samples) - 14.5) < 0.1, `${spokenIn(samples)}`);
	assert.equal(spokenIn(new Int16Array(RATE).fill(3000)), 0, "a hum speaks not");
	assert.deepEqual([silent(new Int16Array(RATE).fill(2)), silent(new Int16Array(RATE).fill(8))], [true, false]);
	assert.equal(wordsOf("Đổi tên cái nút, don't. 我们去").length, 9);
});
