// What Home hears of the topics: what comes up today, by the contract Studio declares.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import {
	type HomeRow as TheirRow,
	type HomeSource as TheirSource,
	homeRows as theirs,
} from "../../studio/home-rows.ts";
import { type HomeRow, type HomeSource, homeRows } from "../at-home.ts";
import type { Skill, Topic } from "../contract.ts";
import { emptyTopic, today } from "../rules.ts";

const DAY = 86_400_000;
const NOW = 100 * DAY;
const skill = (dueAt: number | null, level = 3): Skill => ({
	...{ name: "Waves", level, checks: [], reviews: 0, dueAt, assessed: level > 3, answers: 1 },
});
const topic = (name: string, at: number, ...skills: readonly Skill[]): { name: string; at: number; topic: Topic } => ({
	...{ name, at },
	topic: { ...emptyTopic(), skills: [...skills], placed: true, integrated: true },
});
const names = (all: Parameters<typeof today<ReturnType<typeof topic>>>[0]) => today(all, NOW).map(({ name }) => name);

it("tells Studio's Home by the contract it declares", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const source: TheirSource = () => null;
	const _back: HomeSource = source;
	const rows: readonly TheirRow[] = [] as readonly HomeRow[];
	const _same: readonly HomeRow[] = rows;
	const read = ({ token, component }: ReturnType<typeof theirs>) => [token.name, component];
	assert.deepEqual(read(homeRows("a", source)), read(theirs("a", source)));
});

it("comes up today with reviews due, the longest due first", () => {
	const all = [
		topic("later", NOW, skill(NOW + 1)),
		topic("yesterday", NOW, skill(NOW - DAY)),
		topic("long ago", NOW, skill(NOW - 9 * DAY)),
	];
	assert.deepEqual(names(all), ["long ago", "yesterday"]);
});

it("is else the topic studied last, unless that is long ago, not begun or done", () => {
	const all = [topic("before", NOW - 2 * DAY, skill(null)), topic("last", NOW - DAY, skill(null))];
	assert.deepEqual(names([...all, topic("new", NOW), topic("done", NOW, skill(NOW + DAY, 4))]), ["last"]);
	assert.deepEqual(names([topic("old", NOW - 8 * DAY, skill(null))]), []);
});

it("hangs its character in a phone's bar by the contract Studio declares, 16 by 16", async () => {
	const [mine, theirs] = await Promise.all(
		["../dock-character.ts", "../../studio/dock-character.ts"].map(async (path) =>
			(await readFile(new URL(path, import.meta.url), "utf8")).replace(/^\/\/.*\n/gm, ""),
		),
	);
	assert.equal(mine, theirs);
	const drawings = [...(await readFile(new URL("../in-dock.ts", import.meta.url), "utf8")).matchAll(/`\n([^`]*)`/g)];
	assert.ok(drawings.length > 0);
	for (const [, dots = ""] of drawings)
		assert.deepEqual(new Set(dots.split("\n").map((row) => row.length)), new Set([16]));
});
