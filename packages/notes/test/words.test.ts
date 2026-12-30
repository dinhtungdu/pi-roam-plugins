// How a note is found, shown and named, and what agents are told of it.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { NotePath } from "../contract.ts";
import { told } from "../told.ts";
import { notesIn, vaultsIn, vaultsOn } from "../vaults.ts";
import { fileAddress, fileOfPiece, inMarkup, linkedNote, matching, nameOf, resolved, shown } from "../words.ts";

const found = (...notes: string[]) =>
	notes.map((note, index) => ({ vault: "/v", note, modified: 1_000 - index }) as never);
const names = (query: string, ...notes: string[]) => matching(found(...notes), query, 10).map(({ note }) => note);

it("finds a note without its accents, whichever way its file spells them", () => {
	assert.deepEqual(names("mo quan ca phe", "Mở quán cà phê.md".normalize("NFD"), "Water.md").length, 1);
	assert.deepEqual(names("Đăng ký", "Hồ sơ đăng ký thường trú.md", "Info.md"), ["Hồ sơ đăng ký thường trú.md"]);
	assert.deepEqual(names("coffee", "Coffee resting.md", "Clippings/A coffee.md", "✱ Coffee.md", "Coffee.md"), [
		"Coffee.md",
		"Coffee resting.md",
		"Clippings/A coffee.md",
		"✱ Coffee.md",
	]);
	assert.deepEqual(names("", "B.md", "A.md"), ["B.md", "A.md"], "the last changed first");
	assert.equal(nameOf("Daily/12-26.md"), "12-26");
});

it("shows a note without its front matter, with its links", () => {
	assert.equal(shown("---\ncreated: 1\n---\n# A\n\n---\nB"), "# A\n\n---\nB");
	assert.equal(shown("# A\n---\nx\n---\n"), "# A\n---\nx\n---\n");
	const link = /^\[Q1\]\((.*)\)$/.exec(shown("[[✱ Q1 (new)|Q1]]"));
	assert.equal(linkedNote(link![1]!), "✱ Q1 (new)");
	assert.match(shown("| [[A\\|B]] |"), /^\| \[B\]\(/);
	assert.equal(shown("`[[A]]` and\n```\n[[B]]\n```\n"), "`[[A]]` and\n```\n[[B]]\n```\n");
	assert.equal(linkedNote("Daily/12-26.md#x"), "Daily/12-26.md");
	assert.equal(linkedNote("#part"), undefined);
	assert.equal(linkedNote("%"), undefined);
	assert.equal(inMarkup("Daily/✱ A&B.md"), `markup://open?path=${encodeURIComponent("Daily/✱ A&B.md")}`);
	const notes = ["Deep/Down/A.md", "Top/A.md", "B.md", "Daily/12-26.md"];
	assert.equal(resolved(notes, "A"), "Top/A.md");
	assert.equal(resolved(notes, "B"), "B.md");
	assert.equal(resolved(notes, "Daily/12-26"), "Daily/12-26.md");
	assert.equal(resolved(notes, "C"), undefined);
});

it("reads Obsidian's list of vaults and the notes in them, and nothing hidden", async () => {
	assert.deepEqual(vaultsIn('{"vaults":{"a":{"path":"/a","ts":1},"b":{"path":"/b/","ts":2},"c":null}}'), ["/b", "/a"]);
	assert.deepEqual(vaultsIn("no"), []);
	assert.deepEqual(vaultsIn("null"), []);
	const home = await mkdtemp(join(tmpdir(), "notes-"));
	try {
		const vault = join(home, "vault");
		for (const folder of ["Daily", ".trash", ".obsidian"]) await mkdir(join(vault, folder), { recursive: true });
		for (const file of ["A.md", "Daily/12-26.md", ".trash/B.md", "picture.png"])
			await writeFile(join(vault, file), "x");
		const at = { env: new NodeExecutionEnv({ cwd: "/" }), home: home as never };
		assert.deepEqual(await vaultsOn(at, context), []);
		await mkdir(join(home, ".config/obsidian"), { recursive: true });
		await writeFile(join(home, ".config/obsidian/obsidian.json"), JSON.stringify({ vaults: { a: { path: vault } } }));
		assert.deepEqual(await vaultsOn(at, context), [vault]);
		assert.deepEqual((await notesIn(at, vault, context)).map(({ note }) => note).sort(), ["A.md", "Daily/12-26.md"]);
	} finally {
		await rm(home, { recursive: true, force: true });
	}
});

it("takes no path that leads out of the vault", () => {
	const pattern = new RegExp((NotePath as unknown as { readonly pattern: string }).pattern, "u");
	for (const good of ["A.md", "Daily/12-26.md", "✱ Coffee.md", "What...md", "a..b/c.md"]) assert.match(good, pattern);
	for (const bad of ["../A.md", "a/../../b.md", "/etc/a.md", "A.txt", "./A.md", "a/./b.md"])
		assert.doesNotMatch(bad, pattern);
});

it("tells agents where each note is, and nothing without one", () => {
	assert.equal(told([]), undefined);
	const text = told([{ name: 'The "café"', at: { vault: "/v a" as never, note: "Café.md" } }])!;
	assert.match(text, /<note name="The &quot;café&quot;" path="\/v a\/Café\.md" vault="\/v a" \/>/);
	assert.match(text, /AGENTS\.md/);
});

it("links a note to the page that shows it over Pi's, and reads that address back", () => {
	const path = "/Users/tung/Library/Mobile Documents/vault/Clippings/Inside (the) Mind.md";
	const address = fileAddress("https://pi.example/", path);
	assert.equal(
		address,
		"https://pi.example/?modal=tung.notes.note/Users/tung/Library/Mobile%20Documents/vault/Clippings/Inside%20%28the%29%20Mind.md",
	);
	const piece = new URL(address).searchParams.get("modal")!.split("/").slice(1).map(decodeURIComponent);
	assert.equal(fileOfPiece(piece), path);
	assert.equal(fileOfPiece(["Users", "..", "etc", "x.md"]), undefined);
	assert.equal(fileOfPiece(["Users", "tung", "notes.txt"]), undefined);
});
