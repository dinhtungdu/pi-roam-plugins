// Every assistant there is can be drawn and told apart.
import assert from "node:assert/strict";
import { it } from "node:test";
import { CAST } from "../cast.ts";

it("has each assistant once, drawn inside his grid", () => {
	for (const key of ["id", "name"] as const) assert.equal(new Set(CAST.map((him) => him[key])).size, CAST.length, key);
	for (const { id, look } of CAST)
		for (const part of ["small", "head", "body", "nightcap"] as const)
			for (const row of look[part].split("\n").slice(1)) {
				assert.ok(row.length <= 17, `${id}: ${part} is too wide: ${row}`);
				assert.match(row, /^[.kshwregb]*$/, `${id}: ${part}`);
			}
});
