// What is sent from the server alone: once, in the order it was said, whatever starts anew; and what can't be comes back.
import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { forbidden, type PersonId, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SetupError } from "../hearing.ts";
import { type Message, Outbox } from "../outbox.ts";
import { Recordings } from "../recordings.ts";
import type { Order } from "../route.ts";
import { RATE } from "../sound.ts";

const [ONE, TWO] = ["01a2abe1-f809-4088-897c-76cbb2b6a6f1", "01a2abe1-f809-4088-897c-76cbb2b6a6f2"] as const;
const ANN = { person: "ann" as PersonId, name: "Ann" };
const order = (more: Partial<Order> = {}): Order => ({
	session: "s" as SessionId,
	conversation: "1" as ConversationKey,
	parts: ["wordsHERE"],
	words: "wordsHERE",
	whenBusy: "steer",
	to: "agent",
	pieces: 1,
	seconds: 3,
	...more,
});

/** Says the bytes it hears, a second each, once `ready`. */
async function fresh(root?: string) {
	const at = root ?? (await mkdtemp(join(tmpdir(), "dictation-")));
	const now = { ready: Promise.resolve(), broken: undefined as Error | undefined };
	const hears = {
		open: async (from: string) => {
			const { readFile } = await import("node:fs/promises");
			const bytes = await readFile(from);
			return new Int16Array(bytes.length * RATE).map((_, n) => (bytes[Math.floor(n / RATE)] as number) * 100);
		},
		warm: async () => {},
		write: async (samples: Int16Array) => {
			await now.ready;
			if (now.broken !== undefined) throw now.broken;
			const said: number[] = [];
			for (let n = 0; n < samples.length; n += RATE) said.push((samples[n] ?? 0) / 100);
			return said.filter((each) => each !== 0).join("");
		},
	};
	const recordings = new Recordings(at, hears);
	const sent: Message[] = [];
	const errors: Error[] = [];
	const outbox = new Outbox(
		at,
		recordings,
		async (_by, message) => {
			const error = errors.shift();
			if (error !== undefined) throw error;
			sent.push(message);
		},
		() => {},
		300,
	);
	const put = async (id: string, n: number, ...bytes: number[]) => {
		await recordings.put("ann", id, 0, n, "s/1", new Uint8Array(bytes));
		outbox.arrived("ann", id);
	};
	return { root: at, now, recordings, outbox, sent, errors, put };
}
async function until(is: () => boolean) {
	for (const end = Date.now() + 5000; !is(); await new Promise((done) => setTimeout(done, 5)))
		assert.ok(Date.now() < end, `not in time: ${is}`);
}
const words = (sent: readonly Message[]) => sent.map(({ parts }) => parts.join(""));

it("sends what was said with what stood around it, once all of it is here", async () => {
	const { outbox, sent, put, root } = await fresh();
	const file = { kind: "mention", type: "file", subject: { path: "/a" }, label: "a.ts" } as unknown as string;
	const whole = order({ parts: ["Look: wordsHERE in ", file, ", $& please"], pieces: 2 });
	// The order may be there before any sound, and twice.
	await Promise.all([outbox.take(ANN, ONE, whole), outbox.take(ANN, ONE, whole)]);
	assert.deepEqual(outbox.list("ann"), [{ id: ONE, place: "s/1", seconds: 3 }]);
	assert.deepEqual(outbox.list("bob"), []);
	await put(ONE, 1, 3);
	await put(ONE, 1, 3);
	assert.equal(sent.length, 0);
	await put(ONE, 0, 1, 2);
	await until(() => outbox.list("ann").length === 0);
	assert.deepEqual(sent, [
		{
			session: "s",
			conversation: "1",
			whenBusy: "steer",
			to: "agent",
			parts: ["Look: 123 in ", file, ", $& please"],
			requestId: `dictation:${ONE}`,
		},
	]);
	// Asked again by a page that never heard the answer, nothing is sent and nothing is kept.
	await outbox.take(ANN, ONE, whole);
	await put(ONE, 0, 1, 2);
	assert.deepEqual([outbox.list("ann"), sent.length], [[], 1]);
	assert.deepEqual(await readdir(join(root, "ann", ONE)), ["sent"]);
});

it("keeps two in the order they were said, and doesn't hold up another conversation", async () => {
	const { outbox, sent, put, now } = await fresh();
	const { promise, resolve } = Promise.withResolvers<void>();
	now.ready = promise;
	await put(ONE, 0, 1);
	await outbox.take(ANN, ONE, order({ pieces: 2 }));
	await put(TWO, 0, 2);
	await outbox.take(ANN, TWO, order());
	const other = TWO.replace("f2", "f3");
	await put(other, 0, 3);
	await outbox.take(ANN, other, order({ conversation: "2" as ConversationKey }));
	resolve();
	await until(() => sent.length === 1);
	assert.deepEqual(words(sent), ["3"]);
	await put(ONE, 1, 1);
	await until(() => sent.length === 3);
	assert.deepEqual(words(sent), ["3", "11", "2"]);
});

it("goes on with it in a Pi started anew, and tries again what fails for a moment", async () => {
	const before = await fresh();
	const { promise, resolve } = Promise.withResolvers<void>();
	before.now.ready = promise;
	await before.put(ONE, 0, 1);
	await before.outbox.take(ANN, ONE, order());
	await before.put(TWO, 0, 2);
	await before.outbox.take(ANN, TWO, order());
	before.outbox.close();
	const next = await fresh(before.root);
	next.errors.push(new Error("the worker didn't start"));
	await until(() => next.sent.length === 2);
	assert.deepEqual(words(next.sent), ["1", "2"]);
	assert.equal(before.sent.length, 0);
	resolve();
});

it("brings back what isn't sent, with why, and keeps all of it", async () => {
	const { outbox, sent, put, now, errors, recordings } = await fresh();
	const why = async (id: string) => {
		await until(() => outbox.list("ann").some((item) => item.id === id && item.why !== undefined));
		return outbox.list("ann").find((item) => item.id === id);
	};
	// Silence.
	await put(ONE, 0, 0);
	await outbox.take(ANN, ONE, order({ parts: ["Hello wordsHERE"] }));
	assert.equal((await why(ONE))?.why, "heard");
	// Told of once, to whoever asks first, as often as they ask.
	const typed = { order: { parts: ["Hello wordsHERE"], words: "wordsHERE" } };
	assert.deepEqual(await outbox.back("ann", ONE, "page"), typed);
	assert.deepEqual(await outbox.back("ann", ONE, "page"), typed);
	assert.deepEqual(await outbox.back("ann", ONE, "other"), { order: null });
	assert.deepEqual(await outbox.back("bob", ONE, "page"), { order: null });
	assert.equal(await recordings.left("ann", "s/1"), null, "it is told of by the list alone");
	await outbox.drop("ann", ONE);
	assert.deepEqual(outbox.list("ann"), []);

	// The model is gone; its person may not write there any more.
	now.broken = new SetupError("ffmpeg", "no ffmpeg");
	await put(TWO, 0, 5);
	await outbox.take(ANN, TWO, order());
	assert.deepEqual(await why(TWO), { id: TWO, place: "s/1", seconds: 3, why: "setup", missing: "ffmpeg" });
	now.broken = undefined;
	assert.deepEqual(await recordings.finish("ann", TWO, 1000), { kind: "written", text: "5" }, "Add has it");
	const third = TWO.replace("f2", "f3");
	errors.push(forbidden("no"));
	await put(third, 0, 6);
	await outbox.take(ANN, third, order());
	assert.equal((await why(third))?.why, "closed");
	assert.deepEqual(sent, []);
});

it("says that not all of it came, and sends it as soon as it does", async () => {
	const { outbox, sent, put } = await fresh();
	await put(ONE, 0, 1);
	await outbox.take(ANN, ONE, order({ pieces: 2 }));
	await until(() => outbox.list("ann")[0]?.why === "cut");
	await put(ONE, 1, 2);
	await until(() => sent.length === 1);
	assert.deepEqual(words(sent), ["12"]);
});

it("doesn't send what was taken back in time", async () => {
	const { outbox, sent, put, now } = await fresh();
	const { promise, resolve } = Promise.withResolvers<void>();
	now.ready = promise;
	await put(ONE, 0, 1);
	await outbox.take(ANN, ONE, order());
	await outbox.back("ann", ONE, undefined);
	resolve();
	assert.equal(outbox.list("ann")[0]?.why, "undone");
	await put(TWO, 0, 2);
	await outbox.take(ANN, TWO, order());
	await until(() => sent.length === 1);
	assert.deepEqual(words(sent), ["2"]);
});
