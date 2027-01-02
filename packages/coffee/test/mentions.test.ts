// A chip of a Coffee record gives the agent the record as it is now, and says so when it is gone.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { Ctx, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { expander } from "../worker.ts";

const recipe = { id: "r1", at: 1, method: "pour", name: "Tetsu 4:6", dose: 15, out: 225, steps: "0:00 45g" };
const ctx = {
	get: async () => ({ everything: async () => ({ beans: [], recipes: [recipe], brews: [] }) }),
} as unknown as Ctx<PiRoamPrincipal>;

it("reads the recipe a chip names, fresh, as material", async () => {
	const recipes = expander("recipes", "recipe");
	const found = await recipes.expand({ id: "r1" }, undefined, undefined, ctx);
	assert.equal(found.kind, "expanded");
	if (found.kind === "expanded") {
		const text = (found.content[0] as { text: string }).text;
		assert.match(text, /Tetsu 4:6/);
		assert.match(text, /"dose":15/);
	}
	assert.deepEqual(recipes.ids({ id: "r1" }), [["recipe_id", "r1"]]);
	assert.equal((await recipes.expand({ id: "gone" }, undefined, undefined, ctx)).kind, "unavailable");
});
