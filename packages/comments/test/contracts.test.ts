// What this plugin has a copy of is what the others declare.
import assert from "node:assert/strict";
import { it } from "node:test";
import { MentionAssistant as TheirHim } from "../../assistants/mention-him.ts";
import { type PageTool as TheirTool, pageTool as theirs } from "../../page-bar/page-tools.ts";
import { SessionFace as TheirFace } from "../../studio/session-face.ts";
import { MentionAssistant } from "../mention-him.ts";
import { type PageTool, pageTool } from "../page-tools.ts";
import { SessionFace } from "../session-face.ts";

it("stands in Page bar's row by the contract it declares", () => {
	// Held by the types, both ways: a changed shape doesn't pass the check.
	const tool: TheirTool = () => null;
	const _back: PageTool = tool;
	const read = ({ token, component }: ReturnType<typeof theirs>) => [token.name, component];
	assert.deepEqual(read(pageTool("a.b", tool)), read(theirs("a.b", tool)));
});

it("shows an agent by Studio's face", () => {
	assert.equal(SessionFace.name, TheirFace.name);
});

it("offers the assistant by his own contract", () => {
	const same: typeof TheirHim = MentionAssistant;
	assert.equal(same.name, TheirHim.name);
});
