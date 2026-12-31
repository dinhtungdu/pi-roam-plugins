// Where an agent's comment goes: words as they are read, whatever marks stand among them in the source, and a board's shapes by what is in them.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { Item } from "@earendil-works/pi-roam/v1/canvas";
import { inWords, onBoard } from "../agent-places.ts";

it("finds words as they are read", () => {
	const find = inWords("Glaze the bowls on *Friday* morning.\n\nThen **fire** the bowls.");
	assert.deepEqual(
		{ ...find({ words: "on Friday  morning" }) },
		{
			...{ kind: "words", quote: "on Friday morning", before: "Glazethebowls", after: ".Thenfirethebowls." },
			...{ section: "", tag: "", path: "" },
		},
	);
	// Of two, the one the words before it say.
	assert.equal(find({ words: "the bowls", after: "fire" }).after, ".");
	assert.throws(() => find({ words: "on Saturday" }), /not there/);
	assert.throws(() => find({ words: "the bowls", after: "break" }), /not there/);
	assert.throws(() => find({ shape: "a" }), /takes `words`/);
	// What the page's script writes counts, what stands nowhere doesn't.
	const byScript = inWords("Costs", 'show("Each firing: 9 euros")');
	assert.equal(byScript({ words: "9 euros" }).quote, "9 euros");
	assert.throws(() => byScript({ words: "10 euros" }), /not there/);
});

it("names a shape by the words in it", () => {
	const at = (id: string, x: number, body: object) => ({ id, x, y: 0, w: 100, h: 50, body }) as unknown as Item;
	const find = onBoard([
		at("a", 0, { kind: "rect" }),
		{ ...at("t", 20, { kind: "text", text: "Dry\nslowly" }), y: 10, w: 40, h: 20 } as Item,
		at("l", 200, { kind: "line" }),
	]);
	assert.deepEqual(
		[find({ shape: "a" }).quote, find({ shape: "a" }).path, find({ shape: "a" }).tag],
		["Dry slowly", "item:a", "rect"],
	);
	assert.equal(find({ shape: "l" }).quote, "");
	assert.equal(find({ spot: { x: 1.6, y: -2 } }).path, "spot:2,-2");
	assert.throws(() => find({ shape: "gone" }), /no shape "gone"/);
});
