// Each Coffee screen has its own address, read back as written; anything else goes to the Bar.
import assert from "node:assert/strict";
import { it } from "node:test";
import { CoffeeRoute, type Piece } from "../route.ts";

it("writes each screen's address and reads it back", () => {
	const pieces: Piece[] = [
		{ kind: "home", tab: "bar" },
		{ kind: "home", tab: "shelf" },
		{ kind: "bean", id: "b1" },
		{ kind: "cup", id: "c1", fresh: true },
		{ kind: "recipe", method: "pour", id: "r1" },
		{ kind: "recipe", method: "espresso", from: "c1" },
		{ kind: "recipe", method: "espresso" },
		{ kind: "brew" },
	];
	for (const piece of pieces) {
		const read = CoffeeRoute.parse(CoffeeRoute.format(piece));
		assert.deepEqual(CoffeeRoute.format(read?.value ?? { kind: "brew" }), CoffeeRoute.format(piece));
	}
	assert.deepEqual(CoffeeRoute.parse(["nonsense", "x"])?.value, { kind: "home", tab: "bar" });
	assert.deepEqual(CoffeeRoute.format({ kind: "recipe", method: "pour", id: "r1" }), ["recipe", "pour", "r1"]);
});
