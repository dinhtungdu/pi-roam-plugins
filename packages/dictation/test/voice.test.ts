// The one microphone as a person has it: a tap dictates and sends, a hold talks, and meanwhile the message box is there to
// write in. With the real speech server and the real Cohere, on a phone and a desktop. Skipped without
// PI_ROAM_BROWSER_TESTS=1, CHROMIUM_BIN, the README's set-up and the speech server's models (DICTATION_VOICE_MODELS);
// DICTATION_SHOTS=<folder> keeps pictures, DICTATION_BESIDE=studio,replies runs it with other plugins on.
import assert from "node:assert/strict";
import { it } from "node:test";
import { NO_TALK } from "./voice-speech.ts";

const { BROWSER_SKIP, DESKTOP, PHONE } = await import("@earendil-works/pi-roam/v1/testing");
const { chat } = await import("./talking.ts");

const options = { skip: BROWSER_SKIP || NO_TALK, timeout: 90_000 };
const ON = 'document.querySelector("[data-tung-voice]") !== null';
const HEARD = /đổi tên.*cài đặt.*chạy lại/i;

for (const [device, viewport] of [
	["phone", PHONE],
	["desktop", DESKTOP],
] as const)
	it(`dictates at a tap and talks at a hold, on a ${device}`, options, async (t) => {
		const it = await chat(viewport, t.signal);
		const { browser } = it;
		try {
			await it.shoot(`${device}-rest`);
			// A tap: dictation, sent by its Send.
			await it.press(it.MIC, 60);
			await it.until('document.querySelector("[data-tung-dictating=recording]") !== null');
			assert.equal(await browser.evaluate(ON), false);
			await it.rest(6500);
			await it.press('[data-tung-dictation="send"]', 60);
			await it.said(HEARD, 1);

			// A hold: the first time it asks, and nothing runs before that.
			await it.press(it.MIC, 600);
			await it.until('document.querySelector("[data-tung-voice-setup=unasked]") !== null');
			await it.rest(400);
			await it.shoot(`${device}-ask`);
			await browser.click("[data-tung-voice-accept]");
			await it.until('document.querySelector("[data-tung-voice]") !== null');
			await it.until('document.querySelector("[data-tung-voice-setup]") === null');
			await it.until('document.querySelector("[data-tung-voice=hearing]") !== null');
			await it.shoot(`${device}-hearing`);
			await it.said(HEARD, 2);
			await it.until('document.querySelector("[data-tung-voice=speaking]") !== null');
			await it.shoot(`${device}-speaking`);

			// Meanwhile a message is written and sent, and voice mode stays.
			const words = "And add a test for it.";
			await it.write(words);
			await it.shoot(`${device}-writing`);
			assert.equal(await browser.evaluate(ON), true);
			await browser.click("[data-composer-send]");
			await it.said(/add a test for it/, 1);
			assert.equal(await browser.evaluate(ON), true);

			// A press ends it, the first one only the reading.
			await it.until('document.querySelector("[data-tung-voice=listening]") !== null');
			await it.shoot(`${device}-listening`);
			await it.press("[data-tung-voice]", 60);
			await it.until(`document.querySelector(${JSON.stringify(it.MIC)}) !== null`);
			assert.deepEqual(browser.errors, []);
		} catch (error) {
			await it.shoot(`${device}-failed`);
			throw error;
		} finally {
			await it.close();
		}
	});
