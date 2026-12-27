// What a block is and what a press says.
import assert from "node:assert/strict";
import { it } from "node:test";
import { createParser } from "@openuidev/lang-core";
import { chatLibrary } from "../openui/chat.ts";
import { PROMPT } from "../openui/prompt.ts";
import { choiceIn, inPi, kindOf, replyIn, saidBy, webAddress } from "../source.ts";
import { ANSWERS } from "./answers.ts";

it("tells a drawing from code, also while its first line is written", () => {
	assert.equal(kindOf("root = Card([a])\na = TextContent()", false), "drawing");
	assert.equal(kindOf("roo", true), "maybe");
	assert.equal(kindOf("", true), "maybe");
	assert.equal(kindOf("roo", false), "code");
	assert.equal(kindOf("root = 3", true), "code");
	assert.equal(kindOf("const root = Card()", false), "code");
});

it("says a press and its form in words", () => {
	assert.equal(saidBy("Go on", undefined), "Go on");
	assert.equal(
		saidBy("Build it", {
			"File format": { value: "PDF", componentType: "OptionCards" },
			Include: { value: ["Orders", "Refunds"], componentType: "Chips" },
			Extras: { value: { Notes: true, Totals: false }, componentType: "CheckBoxGroup" },
			"How many": { value: [3], componentType: "Slider" },
			Empty: { value: "", componentType: "Input" },
		}),
		"Build it\n\n- File format: PDF\n- Include: Orders, Refunds\n- Extras: Notes\n- How many: 3",
	);
});

it("opens the web's addresses alone", () => {
	assert.equal(webAddress("https://pi.dev/"), "https://pi.dev/");
	for (const url of ["javascript:alert(1)", "file:///etc/hosts", "nothing", 3])
		assert.equal(webAddress(url), undefined);
});

it("shows the agent only what can be drawn whole", () => {
	const parser = createParser(chatLibrary.toJSONSchema(), chatLibrary.root);
	const blocks = [...`${PROMPT}\n${ANSWERS.join("\n")}`.matchAll(/```openui-lang\n([\s\S]*?)\n```/g)];
	assert.equal(blocks.length, 2 + ANSWERS.length);
	for (const [example, code = ""] of blocks) {
		const { root, meta } = parser.parse(code);
		assert.ok(root !== null, example);
		assert.deepEqual([meta.errors, meta.unresolved, meta.orphaned], [[], [], []], example);
	}
});

it("knows a form's reply by the words of the message", () => {
	const form = `root = Card([f, Ask(["Something else"])])
f = Form("export", go, [a, b])
a = FormControl("Format", Chips("File format", "single", [ChipItem("PDF", "PDF")]))
b = FormControl("Note", TextArea("Note"))
go = Buttons([Button("Build it"), Button("You decide", null, "secondary")])`;
	const said = saidBy("Build it", { "File format": { value: "PDF" }, Note: { value: "Short\nand plain" } });
	assert.deepEqual(replyIn(form, said), {
		said: "Build it",
		fields: [
			["File format", "PDF"],
			["Note", "Short\nand plain"],
		],
	});
	assert.deepEqual(replyIn(form, "You decide"), { said: "You decide", fields: [] });
	assert.equal(replyIn(form, "Something else"), undefined);
	assert.equal(replyIn(form, "Build it all again, please"), undefined);
	assert.equal(replyIn('root = Card([Ask(["Build it"])])', "Build it"), undefined);
});

it("knows the choice a message makes", () => {
	const code = `root = Card([c])
c = Choices(["Setup"], [a, b], "Go with")
a = Choice("SQLite", "My pick", ["None"])
b = Choice("SQLite 4", "Not out", ["None"])`;
	assert.equal(choiceIn(code, "Go with SQLite"), "Go with SQLite");
	assert.equal(choiceIn(code, "Go with SQLite 4"), "Go with SQLite 4");
	assert.equal(choiceIn(code, "I'd like SQLite"), undefined);
	assert.equal(choiceIn(code, "Go with SQLite, but on a server"), undefined);
	assert.equal(choiceIn('root = Card([Ask(["Use SQLite"])])', "Use SQLite"), undefined);
});

it("opens what is in Pi by its ids, and nothing else that way", () => {
	assert.deepEqual(inPi("pi:01a2-b/01a2-c"), { workspace: "01a2-b", thing: "01a2-c" });
	assert.deepEqual(inPi("pi:01a2-b"), { workspace: "01a2-b", thing: undefined });
	for (const url of ["pi:", "pi:a/b/c", "pi:../x", "https://pi.dev/", 3]) assert.equal(inPi(url), undefined);
});
