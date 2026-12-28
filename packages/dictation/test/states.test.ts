// What a person sees and can press in each state of a recording, and that nothing they said is lost by a press or by
// going elsewhere. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; needs no voice and no model.
// DICTATION_SHOTS=<folder> keeps pictures, DICTATION_BESIDE=studio runs it with other plugins on.
import assert from "node:assert/strict";
import { it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { FIELD, MIC, open, SEND as SPOKEN, there, USE } from "./pretended.ts";

const options = { skip: BROWSER_SKIP, timeout: 45_000 };
const SEND = "[data-composer-send]";
const DISCARD = '[data-tung-dictation="discard"]';
const UNDO = '[data-tung-dictation="undo"]';
const words = `document.querySelector(${JSON.stringify(FIELD)}).textContent`;
const says = (text: string) =>
	`document.querySelector("[data-composer-field]").textContent.includes(${JSON.stringify(text)})`;
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));
const heard = (seconds: number) =>
	`(() => { const [m, s] = (document.querySelector("[data-tung-dictating=recording] > span")?.textContent ?? "0:0").split(":"); return m * 60 + +s >= ${seconds}; })()`;
const WRITTEN = { kind: "written", text: "Rename the button." } as const;
/** What a finger on (`x`, `y`) from the middle of `selector` presses. */
const pressed = (selector: string, x: number, y: number) =>
	`(() => { const { left, top, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return document.elementFromPoint(left + width / 2 + ${x}, top + height / 2 + ${y})?.closest("button")?.matches(${JSON.stringify(selector)}) === true; })()`;
/** What of the row is outside the message box, over what is written in it, or cut off. */
const CUT = `(() => {
	const box = document.querySelector("[data-composer-field]").getBoundingClientRect();
	const text = document.querySelector("[data-message]").getBoundingClientRect();
	// Nothing is written over it in a phone's small message box (Studio's).
	const seen = document.querySelector("[data-studio-chat=rest]") === null;
	const row = document.querySelector("[data-tung-dictating]");
	const out = [row, ...row.querySelectorAll("*:not(svg, svg *)")].filter((each) => each.getClientRects().length > 0).filter((each) => {
		const { left, right, top, bottom } = each.getBoundingClientRect();
		const { overflowX } = getComputedStyle(each);
		return left < box.left || right > box.right || top < (seen ? text.bottom - 1 : 0) || bottom > box.bottom || (overflowX !== "visible" && each.scrollWidth > each.clientWidth);
	});
	if (document.documentElement.scrollWidth > innerWidth) out.push(document.documentElement);
	return out.map((each) => each.outerHTML.slice(0, 200));
})()`;

it("has room for a thumb, and leaves Send alone while something waits, on a phone", options, async (t) => {
	const { browser, close, until, shoot, write } = await open(PHONE, t.signal);
	try {
		await write();
		await browser.type(FIELD, "Hello");
		const mic = await browser.box(MIC);
		const send = await browser.box(SEND);
		const { height } = await browser.box("[data-composer-field]");
		assert.ok(send.x - (mic.x + mic.width) >= 11, "a press beside the microphone doesn't send");
		assert.ok(Math.abs(mic.y + mic.height / 2 - send.y - send.height / 2) < 0.5);
		for (const [x, y] of [
			[0, -21],
			[0, 21],
			[-21, 0],
			[21, 0],
		] as const)
			assert.equal(await browser.evaluate(pressed(MIC, x, y)), true, `${x}, ${y}`);

		await browser.click(MIC);
		await browser.wait(heard(2));
		for (const end of [DISCARD, USE, SPOKEN])
			for (const y of [-21, 21]) assert.equal(await browser.evaluate(pressed(end, 0, y)), true, `${end} ${y}`);
		await shoot("phone-recording");

		// Dropped, it can be had back; and Send is there all the while.
		await browser.click(DISCARD);
		await browser.wait(there(UNDO));
		await shoot("phone-discarded");
		assert.equal(await browser.evaluate(pressed(SEND, 0, 0)), true);
		await browser.click(UNDO);
		await until("left");
		await shoot("phone-left");
		assert.equal((await browser.box("[data-composer-field]")).height, height, "the message box keeps its height");
		assert.deepEqual(await browser.evaluate(CUT), []);
		assert.equal(await browser.evaluate(pressed(SEND, 0, 0)), true);
		assert.equal(await browser.evaluate("window.pretended.dropped"), 0);
	} finally {
		await close();
	}
});

it("gives a thumb its room on a turned phone, and stays one line on the smallest", options, async (t) => {
	const { browser, close, pretend, until } = await open(PHONE, t.signal);
	const LINES = `(() => { const said = document.createRange(); said.selectNodeContents(document.querySelector("[data-tung-dictating] output")); return new Set([...said.getClientRects()].map(({ top }) => top)).size; })()`;
	const oneLine = async (what: string) => {
		await browser.wait(says(what));
		assert.equal(await browser.evaluate(LINES), 1, what);
		assert.deepEqual(await browser.evaluate(CUT), [], what);
	};
	try {
		await browser.size({ width: 844, height: 390, phone: true });
		// Its message box is Pi's own by then.
		await browser.wait(`!${there("[data-studio-chat]")}`);
		await rest(300);
		await browser.click(MIC);
		await browser.wait(heard(1));
		for (const end of [DISCARD, USE, SPOKEN])
			for (const y of [-21, 21]) assert.equal(await browser.evaluate(pressed(end, 0, y)), true, `${end} ${y}`);
		const [stop, send] = [await browser.box(USE), await browser.box(SPOKEN)];
		assert.equal(send.x - stop.x - stop.width, 8, "a pair");
		// All 44 of each are its own: the two meet in the middle.
		for (const x of [-23, 19]) assert.equal(await browser.evaluate(pressed(USE, x, 0)), true, `Stop, ${x}`);
		for (const x of [-19, 23]) assert.equal(await browser.evaluate(pressed(SPOKEN, x, 0)), true, `Send, ${x}`);
		await browser.click(DISCARD);

		await browser.size({ width: 320, height: 568, phone: true });
		await pretend({ voice: 0 });
		await browser.click(MIC);
		await oneLine("Can't hear you yet");
		await pretend({ microphone: "NotReadableError" });
		await browser.evaluate(
			`void window.pretended.streams.at(-1).getAudioTracks()[0].dispatchEvent(new Event("ended"))`,
		);
		await oneLine("Paused, mic in use");
		await browser.click(USE);
		await until("writing");
		await oneLine("Writing it down…");
	} finally {
		await close();
	}
});

it("keeps what couldn't be written down, and lets go of what was dropped", options, async (t) => {
	const { browser, close, pretend, until, shoot } = await open(PHONE, t.signal);
	try {
		await browser.click(MIC);
		await browser.wait(heard(1));
		// What couldn't be written down is kept, also as what went wrong is closed.
		await pretend({ written: { kind: "failed", why: "setup", missing: "Cohere Transcribe" } });
		await browser.click(USE);
		await until("failed");
		await browser.wait(says("Your recording is saved."));
		await shoot("phone-failed");
		assert.deepEqual(await browser.evaluate(CUT), []);
		await browser.click(DISCARD);
		await until("left");
		await pretend({ written: WRITTEN });
		await browser.click(USE);
		await browser.wait(there(MIC));
		assert.equal(await browser.evaluate(words), WRITTEN.text);
		await browser.wait("window.pretended.dropped === 1");

		// Dropped for good, it goes.
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(DISCARD);
		await browser.wait(there(UNDO));
		await browser.wait(`!(${there(UNDO)}) && window.pretended.dropped === 2`);
	} finally {
		await close();
	}
});

it("says why it doesn't hear, before a person speaks for nothing", options, async (t) => {
	const { browser, close, pretend, until, shoot } = await open(PHONE, t.signal);
	const off = `window.pretended.streams.every((each) => each.getTracks().every((track) => track.readyState === "ended"))`;
	try {
		// Nothing installed: told at once, with the microphone off and nothing kept.
		await pretend({ missing: "ffmpeg" });
		await browser.click(MIC);
		await until("failed");
		await browser.wait(says("ffmpeg isn't installed where Pi runs."));
		await browser.wait(off);
		assert.equal(await browser.evaluate(says("is kept")), false);
		assert.deepEqual(await browser.evaluate(CUT), []);
		await pretend({ missing: null, microphone: "NotAllowedError" });
		await browser.click(USE);
		await browser.wait(says("Allow the microphone in the browser."));
		await shoot("phone-blocked");
		assert.deepEqual(await browser.evaluate(CUT), []);

		// Allowed now, and muted: that is said, until somebody is heard.
		await pretend({ microphone: null, voice: 0 });
		await browser.click(USE);
		await browser.wait(says("Can't hear you yet"));
		await shoot("phone-unheard");
		await pretend({ voice: 0.5 });
		await browser.wait(there("[data-tung-dictating=recording] canvas"));
		// A person who thinks for a while is told nothing.
		await pretend({ voice: 0 });
		await rest(500);
		assert.equal(await browser.evaluate(says("Can't hear")), false);

		// Something else takes it, and it goes on by itself once that lets go, also while it is looked at.
		await pretend({ microphone: "NotReadableError", voice: 0.5 });
		await browser.evaluate(
			`void window.pretended.streams.at(-1).getAudioTracks()[0].dispatchEvent(new Event("ended"))`,
		);
		await browser.wait(says("Paused, mic in use"));
		await shoot("phone-paused");
		assert.deepEqual(await browser.evaluate(CUT), []);
		await pretend({ microphone: null });
		await browser.wait(there("[data-tung-dictating=recording] canvas"));
	} finally {
		await close();
	}
});

it("keeps words that are written down while their person is elsewhere", options, async (t) => {
	const { browser, close, pretend, until, go } = await open(DESKTOP, t.signal);
	try {
		await browser.click(MIC);
		await browser.wait(heard(1));
		await browser.click(USE);
		await until("writing");
		await go(1);
		await browser.wait(there(MIC));
		await rest(2000);
		await pretend({ written: WRITTEN });
		await rest(300);
		assert.equal(await browser.evaluate("window.pretended.dropped"), 0);
		await go(0);
		await until("left");
		await browser.click(USE);
		await browser.wait(`${words} === ${JSON.stringify(WRITTEN.text)}`);
		// A very long one says its hours.
		await pretend({ left: 11_557 });
		await go(1);
		await until("left");
		await browser.wait(says("3:12:37"));
		assert.deepEqual(browser.errors, []);
	} finally {
		await close();
	}
});
