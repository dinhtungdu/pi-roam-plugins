// Voice mode's parts on the server and the worker, each alone.
import assert from "node:assert/strict";
import { it } from "node:test";
import { isCommand, roomOf } from "../voice/bridge.ts";
import { microphoneError } from "../voice/engine.ts";
import { setVoice, VOICE_PROMPT, voiceSection } from "../voice/mode.ts";
import { Near } from "../voice/near.ts";
import { OFF } from "../voice/process.ts";
import { setupOf } from "../voice/server.ts";
import { startWriter } from "../voice/writer.ts";

it("gives each person a room for each conversation", () => {
	const room = roomOf("s-1", "1", "ann");
	assert.match(room, /^p2-[A-Za-z0-9_-]{3,160}$/);
	assert.equal(room, roomOf("s-1", "1", "ann"));
	assert.notEqual(room, roomOf("s-1", "1", "leo"));
	assert.notEqual(room, roomOf("s-1", "2", "ann"));
});

it("passes the room's commands only", () => {
	for (const type of ["reset", "vad", "config", "cancel"]) assert.ok(isCommand(JSON.stringify({ type })), type);
	assert.ok(isCommand(JSON.stringify({ type: "speak", id: "a-0", text: "Hello." })));
	assert.equal(isCommand(JSON.stringify({ type: "speak", id: "a-0", text: "x".repeat(2001) })), false);
	for (const other of ['{"type":"join"}', "not json", "null"]) assert.equal(isCommand(other), false, other);
});

it("starts and downloads nothing until the licence is accepted", () => {
	const at = (accepted: boolean, how: Partial<typeof OFF>) => setupOf(accepted, { ...OFF, ...how });
	assert.equal(at(false, { phase: "ready" }).state, "unasked");
	assert.equal(at(true, {}).state, "starting");
	assert.deepEqual(at(true, { phase: "downloading", done: 366e6, total: 1070e6 }), {
		state: "downloading",
		percent: 34,
		total: 1070e6,
		problem: null,
	});
	assert.equal(at(true, { phase: "failed", problem: "no space left" }).problem, "no space left");
	assert.equal(at(true, { phase: "ready" }).state, "ready");
});

it("asks for answers to be read aloud while any page has it on", () => {
	const [phone, desk] = [{}, {}];
	setVoice("7", phone, true);
	setVoice("7", desk, true);
	setVoice("7", desk, false);
	assert.equal(voiceSection("7"), VOICE_PROMPT);
	assert.equal(voiceSection("8"), undefined, "another conversation");
	setVoice("7", phone, false);
	assert.equal(voiceSection("7"), undefined);
});

it("says what to do about a microphone", () => {
	assert.match(microphoneError(new DOMException("", "NotAllowedError")), /allow it for this site/);
	assert.match(microphoneError(new DOMException("", "NotReadableError")), /in use/);
});

it("writes down for the speech server alone, and says so when it can't", async () => {
	const heard: number[] = [];
	const writer = await startWriter(async (samples) => {
		heard.push(...samples);
		if (samples[0] === 0) throw new Error("no model");
		return "Đổi tên cái nút.";
	});
	const ask = (samples: number[], token = writer.token) =>
		fetch(writer.url, {
			method: "POST",
			headers: { authorization: `Bearer ${token}` },
			body: new Uint8Array(new Int16Array(samples).buffer),
		});
	try {
		assert.equal((await ask([1, -2, 300], "wrong")).status, 401);
		assert.deepEqual(heard, []);
		const answer = await ask([1, -2, 300]);
		assert.equal(await answer.text(), "Đổi tên cái nút.");
		assert.deepEqual(heard, [1, -2, 300]);
		assert.equal((await ask([0])).status, 503);
	} finally {
		await writer.close();
	}
});

it("knows a voice further away by how loud the person is, once they have spoken", () => {
	const near = new Near();
	/** Words between breaths. */
	const say = (loud: number, words = true) => {
		near.begin();
		for (let n = 0; n < 40; n++) near.hear(n % 4 === 0 ? 0.001 : loud);
		const far = near.far;
		near.end();
		return [far, near.written(words)];
	};
	assert.deepEqual(say(0.01), [false, false], "nobody was heard before");
	const quiet = new Near();
	quiet.begin();
	quiet.end();
	assert.equal(quiet.written(true), false);
	for (const loud of [0.1, 0.12, 0.08]) assert.deepEqual(say(loud), [false, false]);
	assert.deepEqual(say(0.03), [false, false], "they lean back");
	assert.deepEqual(say(0.004), [true, true], "a television");
	assert.deepEqual(say(0.004), [true, true], "it never becomes what is usual");
	assert.deepEqual(say(0.1), [false, false]);
});

it("measures each final against its own utterance after one the room ended without a final", () => {
	const near = new Near();
	const speak = (loud: number) => {
		near.begin();
		for (let n = 0; n < 40; n++) near.hear(loud);
		near.end();
	};
	for (let n = 0; n < 3; n++) {
		speak(0.1);
		near.written(true);
	}
	speak(0.001);
	near.unheard();
	speak(0.1);
	assert.equal(near.written(true), false, "the person, not the blip a reset ended");
});
