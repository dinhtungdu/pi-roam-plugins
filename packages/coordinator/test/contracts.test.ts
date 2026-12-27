// What this plugin names of Studio's by a copy, held to what Studio declares.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { it } from "node:test";
import {
	type HomeRow as TheirRow,
	type HomeSource as TheirSource,
	homeRows as theirs,
} from "../../studio/home-rows.ts";
import { SessionFace as TheirFace } from "../../studio/session-face.ts";
import { type HomeRow, type HomeSource, homeRows } from "../at-home.ts";
import { SessionFace } from "../session-face.ts";

it("tells Studio's Home by the contract it declares", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const source: TheirSource = () => null;
	const _back: HomeSource = source;
	const rows: readonly TheirRow[] = [] as readonly HomeRow[];
	const _same: readonly HomeRow[] = rows;
	const read = ({ token, component }: ReturnType<typeof theirs>) => [token.name, component];
	assert.deepEqual(read(homeRows("a", source)), read(theirs("a", source)));
});

it("asks for a session's creature by the name and the props Studio has", () => {
	const _mine: typeof SessionFace = TheirFace;
	const _theirs: typeof TheirFace = SessionFace;
	assert.equal(SessionFace.name, TheirFace.name);
});

it("heads its page by the same file as Tutor", async () => {
	for (const name of ["page-head.tsx", "page-head.module.css"]) {
		const [mine, theirs] = await Promise.all(
			["../", "../../tutor/"].map((at) => readFile(new URL(at + name, import.meta.url), "utf8")),
		);
		assert.equal(mine, theirs, name);
	}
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
