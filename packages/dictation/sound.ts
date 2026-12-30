// Sound as the speech model takes it, 16,000 samples a second, and where to cut it: between words, not in one.

export const RATE = 16_000;
const HEADER = 44;
/** A look at the sound: 20 ms. */
const FRAME = RATE / 50;
/** As long as a breath between two sentences: 440 ms. One within a sentence is shorter. */
const BREATH = 22;
/** As between two words: 80 ms. */
const PAUSE = 4;

/** The samples of a WAV file as ffmpeg writes one: its header, whose data may have others before it, then the sound. */
export function samplesOf(wav: Uint8Array): Int16Array {
	const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
	let at = 12;
	while (at + 8 <= wav.byteLength) {
		const size = view.getUint32(at + 4, true);
		if (view.getUint32(at, false) === 0x64617461) {
			const end = Math.min(at + 8 + size, wav.byteLength);
			const from = wav.byteOffset + at + 8;
			// Copied from the memory itself: a Buffer's own `slice` would bring the header along.
			return new Int16Array(wav.buffer.slice(from, from + end - at - 8 - ((end - at) % 2)));
		}
		at += 8 + size + (size % 2);
	}
	return new Int16Array();
}

export function wavOf(samples: Int16Array): Uint8Array {
	const wav = new Uint8Array(HEADER + samples.byteLength);
	const view = new DataView(wav.buffer);
	const word = (at: number, text: string) => {
		for (let n = 0; n < text.length; n++) view.setUint8(at + n, text.charCodeAt(n));
	};
	word(0, "RIFF");
	view.setUint32(4, wav.byteLength - 8, true);
	word(8, "WAVEfmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, RATE, true);
	view.setUint32(28, RATE * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	word(36, "data");
	view.setUint32(40, samples.byteLength, true);
	wav.set(new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), HEADER);
	return wav;
}

/** The middle of the quietest breath in the last `within` samples: up to there it can be written down already. */
export function cutOf(samples: Int16Array, within: number): number {
	const from = Math.max(0, samples.length - within);
	return from + (breathsIn(samples.subarray(from))[0]?.at ?? samples.length - from);
}

/** The quietest place from `from` to `to`, as short as a pause between two words: for a cut there. */
export function dipIn(samples: Int16Array, from: number, to: number): number {
	let best = from;
	let least = Number.POSITIVE_INFINITY;
	for (let at = from; at + PAUSE * FRAME <= to; at += FRAME) {
		let loud = 0;
		for (let n = 0; n < PAUSE; n++) loud += powerAt(samples, at + n * FRAME);
		if (loud < least) [best, least] = [at, loud];
	}
	return Math.round(best + (PAUSE * FRAME) / 2);
}

/** Every place a breath could be, by its middle, the quietest first and the earliest of those as quiet. */
function breathsIn(samples: Int16Array): { readonly at: number; readonly loud: number }[] {
	const loud: number[] = [];
	for (let at = 0; at + FRAME <= samples.length; at += FRAME) loud.push(powerAt(samples, at));
	const breaths: { at: number; loud: number }[] = [];
	let sum = 0;
	for (let n = 0; n < loud.length; n++) {
		sum += (loud[n] as number) - (loud[n - BREATH] ?? 0);
		if (n >= BREATH - 1) breaths.push({ at: Math.round((n + 1 - BREATH / 2) * FRAME), loud: sum });
	}
	return breaths.sort((a, b) => a.loud - b.loud);
}

function powerAt(samples: Int16Array, at: number): number {
	let sum = 0;
	for (let n = at; n < at + FRAME; n++) sum += (samples[n] as number) ** 2;
	return sum;
}

/** How loud each look at the sound is, in decibels over the faintest there is. */
function loudness(samples: Int16Array): number[] {
	const loud: number[] = [];
	for (let at = 0; at + FRAME <= samples.length; at += FRAME)
		loud.push(10 * Math.log10(powerAt(samples, at) / FRAME + 1));
	return loud;
}

/** Nothing at all: a microphone that is off. Whoever speaks low far from it is fainter than one would think. */
export const silent = (samples: Int16Array): boolean => samples.every((each) => Math.abs(each) <= 2);

/** How many seconds of it stand out from what is quiet in it, as a voice does; none where all is as loud. */
export function spokenIn(samples: Int16Array): number {
	const loud = loudness(samples);
	const sorted = loud.toSorted((a, b) => a - b);
	const quiet = sorted[Math.floor(sorted.length * 0.1)] ?? 0;
	const voice = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
	if (voice - quiet < 8) return 0;
	const over = quiet + (voice - quiet) * 0.35;
	return (loud.filter((each) => each > over).length * FRAME) / RATE;
}

/** Words, and signs where a language writes without spaces. */
export const wordsOf = (text: string): string[] =>
	text.toLowerCase().match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}\p{M}]+/gu) ?? [];

/** How long it takes to say, in letters: a digit is a word, and a sign or a syllable of some languages some letters. */
export function lengthOf(text: string): number {
	const count = (of: RegExp) => text.match(of)?.length ?? 0;
	const signs = count(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu);
	return count(/\p{L}/gu) + 2 * signs + 4 * count(/\p{N}/gu);
}
