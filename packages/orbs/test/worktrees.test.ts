import assert from "node:assert/strict";
import { it } from "node:test";
import { MovesFirst as Theirs } from "../../worktrees/contract.server.ts";
import { MovesFirst } from "../worktrees.ts";

it("tells Worktrees by the registry it declares", () => {
	assert.deepEqual(MovesFirst, Theirs);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const theirs: Theirs = { machine: "a.b" as never, before: async () => {}, folderOf: async () => undefined };
	const _same: Theirs = theirs satisfies MovesFirst;
});
