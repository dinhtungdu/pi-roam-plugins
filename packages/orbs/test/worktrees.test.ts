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

it("answers Worktrees' start page question by the name and props it declares", async () => {
	const theirs = await import("../../worktrees/start-away.ts");
	const ours = await import("../start-away.ts");
	assert.equal(ours.START_AWAY, theirs.START_AWAY);
	const props: import("../../worktrees/start-away.ts").StartAwayProps = {
		workspace: "w" as never,
		children: () => null,
	};
	const _same: import("../start-away.ts").StartAwayProps = props;
});
