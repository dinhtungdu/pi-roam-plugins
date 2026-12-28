// Writes licenses/rust-crates.txt: every crate linked into pi-speech on any system it is built for, with its licence
// texts, which most ask to be passed on with the executable. `--check`: fails when the file is out of date.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TARGETS = [
	"x86_64-unknown-linux-musl",
	"aarch64-unknown-linux-musl",
	"aarch64-apple-darwin",
	"x86_64-apple-darwin",
	"x86_64-pc-windows-msvc",
	"aarch64-pc-windows-msvc",
];
const speech = dirname(dirname(fileURLToPath(import.meta.url)));
const crates = new Map();
for (const target of TARGETS) {
	const { packages, resolve } = JSON.parse(
		execFileSync("cargo", ["metadata", "--locked", "--format-version", "1", "--filter-platform", target], {
			cwd: speech,
			encoding: "utf8",
			maxBuffer: 1 << 28,
		}),
	);
	const nodes = new Map(resolve.nodes.map((node) => [node.id, node]));
	const byId = new Map(packages.map((each) => [each.id, each]));
	const next = packages.filter((each) => each.name === "pi-speech").map((each) => each.id);
	const seen = new Set(next);
	for (let id = next.pop(); id !== undefined; id = next.pop()) {
		const each = byId.get(id);
		if (each.source !== null) crates.set(`${each.name} ${each.version}`, each);
		// Linked in: no build or test dependency.
		for (const { pkg, dep_kinds } of nodes.get(id).deps)
			if (!seen.has(pkg) && dep_kinds.some(({ kind }) => kind === null)) {
				seen.add(pkg);
				next.push(pkg);
			}
	}
}
/** Each text once, with the crates that carry it. */
const texts = new Map();
const lines = [];
for (const [name, each] of [...crates].sort(([a], [b]) => (a < b ? -1 : 1))) {
	const folder = dirname(each.manifest_path);
	const files = readdirSync(folder).filter((file) => /^(licen[cs]e|copying|notice|unlicense|copyright)/i.test(file));
	lines.push(
		`- ${name}: ${each.license ?? each.license_file ?? "see its repository"}${each.repository ? `, ${each.repository}` : ""}${files.length === 0 ? " (its package carries no text)" : ""}`,
	);
	for (const file of files) {
		const path = join(folder, file);
		if (!existsSync(path)) continue;
		let text;
		try {
			text = readFileSync(path, "utf8").replaceAll("\r\n", "\n").trim();
		} catch {
			continue; // a folder of texts
		}
		texts.set(text, [...(texts.get(text) ?? []), name]);
	}
}
const out = [
	`The Rust crates linked into pi-speech (${crates.size}), made by speech/scripts/notices.mjs.`,
	lines.join("\n"),
	...[...texts].map(([text, names]) => `${"=".repeat(100)}\n${names.join(", ")}\n${"=".repeat(100)}\n\n${text}`),
].join("\n\n");
const file = join(speech, "..", "licenses", "rust-crates.txt");
if (process.argv.includes("--check")) {
	if (!existsSync(file) || readFileSync(file, "utf8") !== `${out}\n`)
		throw new Error("licenses/rust-crates.txt is out of date: node speech/scripts/notices.mjs");
} else writeFileSync(file, `${out}\n`);
console.log(`${crates.size} crates, ${texts.size} texts`);
