// What this plugin names of Studio's by a copy, held to what Studio declares.
import assert from "node:assert/strict";
import { it } from "node:test";
import { SessionFace as TheirFace } from "../../studio/session-face.ts";
import { SessionFace } from "../session-face.ts";

it("asks for a session's creature by the name and the props Studio has", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const _mine: typeof SessionFace = TheirFace;
	const _theirs: typeof TheirFace = SessionFace;
	assert.equal(SessionFace.name, TheirFace.name);
});
