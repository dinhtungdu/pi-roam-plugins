// What Replies hears of a session's copy, and that the copy of its contract here is as it declares it.

import assert from "node:assert/strict";
import { it } from "node:test";
import type { ComponentType } from "react";
import {
	type SessionAction as TheirAction,
	SessionActions as TheirActions,
	ArchiveHolds as TheirHolds,
	SessionLines as Theirs,
} from "../../replies/contract.server.ts";
import { type PillAction as TheirPill, offered as theirs } from "../../replies/contract.web.ts";
import { type SessionSignProps as TheirSignProps, sessionSign as theirSessionSign } from "../../studio/session-sign.ts";
import { offered, type PillAction } from "../pills.web.ts";
import { ArchiveHolds, leftBehind, type SessionAction, SessionActions, SessionLines } from "../replies.ts";
import { type SessionSignProps, sessionSign } from "../session-sign.ts";

type Sign = ComponentType<SessionSignProps>;
type TheirSign = ComponentType<TheirSignProps>;

it("gives Studio its sign as it declares it", () => {
	const sign: Sign = ({ children }) => children(undefined);
	const theirSign: TheirSign = sign satisfies Sign;
	const [ours, theirs] = [sessionSign("a", sign), theirSessionSign("a", theirSign)];
	assert.deepEqual([ours.token.name, ours.component], [theirs.token.name, theirs.component]);
});

it("tells Replies by the registry it declares", () => {
	assert.deepEqual([SessionLines, ArchiveHolds], [Theirs, TheirHolds]);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const [ours, theirs]: [Theirs, SessionLines] = [{ lines: async () => [] }, { lines: async () => [] }];
	const _same: [SessionLines, Theirs] = [ours, theirs];
	const holds: TheirHolds = { holds: async () => true };
	const _held: TheirHolds = holds satisfies ArchiveHolds;
});

it("says whether work would be left behind", () => {
	assert.match(leftBehind({ dirty: 2, ahead: 1 }), /2 changed files .* 1 commits .* leave them behind/);
	assert.match(leftBehind({ dirty: 0, ahead: 0 }), /Nothing of its work is left/);
});

it("offers its pills as Replies declares them", () => {
	assert.deepEqual(SessionActions, TheirActions);
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const action: TheirAction = { id: "a", says: "It does.", fits: async () => true };
	const _ours: SessionAction = action;
	const pill: TheirPill = {
		id: "a",
		title: { namespace: "a", key: "a", params: [] },
		icon: () => null,
		use: () => undefined,
	};
	const ours: PillAction = pill;
	const _back: TheirPill = ours;
	const read = ([entry]: ReturnType<typeof theirs>) => [
		entry?.token.name,
		(entry?.component as unknown as (props: object) => unknown)({ children: (one: unknown) => one }),
	];
	assert.deepEqual(read(offered([ours])), read(theirs([pill])));
	assert.deepEqual(read(offered([ours])), ["a", pill]);
});
