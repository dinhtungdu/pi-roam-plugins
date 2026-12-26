// Four small projects as people have them, each in a folder of its own with git: a page with a database, a command line
// tool that asks back, a service, and a library.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const WEB = {
	"package.json": JSON.stringify({ name: "allotment", type: "module", scripts: { dev: "node server.js" } }),
	"README.md": "# Allotment\n\nWhat grows in which bed. `npm run dev`, then open the page.\n",
	".gitignore": ".env\ndata/\n",
	".env": "DATABASE_URL=postgres://ann:hunter2222@db.example.com/live\n",
	".env.example": "DATABASE_URL=\n",
	"server.js": `import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
mkdirSync("data", { recursive: true });
const db = new DatabaseSync("data/beds.db");
db.exec("CREATE TABLE IF NOT EXISTS beds (id INTEGER PRIMARY KEY, name TEXT, plant TEXT)");
const page = readFileSync("page.html");
createServer(async (request, response) => {
	if (request.url === "/api/beds" && request.method === "POST") {
		let body = "";
		for await (const chunk of request) body += chunk;
		const { name, plant } = JSON.parse(body);
		db.prepare("INSERT INTO beds (name, plant) VALUES (?, ?)").run(name, plant);
		console.log("planted", plant, "in", name);
		return response.writeHead(201, { "content-type": "application/json" }).end("{}");
	}
	if (request.url.startsWith("/api/beds/") && request.method === "DELETE") {
		db.prepare("DELETE FROM beds WHERE id = ?").run(Number(request.url.slice(10)));
		return response.writeHead(204).end();
	}
	if (request.url === "/api/beds") return response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(db.prepare("SELECT * FROM beds").all()));
	if (request.url === "/") return response.writeHead(200, { "content-type": "text/html" }).end(page);
	response.writeHead(404).end();
}).listen(Number(process.env.PORT ?? 4100), () => console.log("Allotment listens"));
`,
	"page.html": `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Allotment</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
<style>
:root{color-scheme:light dark}body{font:17px/1.5 Inter,system-ui,sans-serif;margin:0 auto;max-width:640px;padding:24px 20px}
h1{font-size:28px;margin:0 0 20px}form{display:grid;gap:14px;margin-bottom:28px}label{display:grid;gap:6px}
input,select,button{font:inherit;padding:11px 14px;border-radius:10px;border:1px solid #8886}button{cursor:pointer}
form>button{background:#2f7d4f;color:#fff;border:0}ul{list-style:none;padding:0;display:grid;gap:10px}
li{display:flex;justify-content:space-between;align-items:center;border:1px solid #8884;border-radius:12px;padding:10px 14px}
</style>
<h1>Allotment</h1>
<form><label>Bed<input name="name" placeholder="North side"></label>
<label>Plant<select name="plant"><option>Beans</option><option>Leeks</option><option>Squash</option></select></label>
<label>Gate code<input type="password" name="code"></label>
<button>Plant it</button></form>
<ul></ul><p id="none" hidden>Nothing grows yet.</p>
<script>
const list = document.querySelector("ul");
async function show() {
	const beds = await (await fetch("/api/beds")).json();
	document.querySelector("#none").hidden = beds.length > 0;
	list.replaceChildren(...beds.map((bed) => {
		const row = document.createElement("li");
		row.innerHTML = "<span></span><button>Remove</button>";
		row.firstChild.textContent = bed.plant + " in " + bed.name;
		row.lastChild.onclick = async () => {
			if (!confirm("Remove " + bed.plant + "?")) return;
			await fetch("/api/beds/" + bed.id, { method: "DELETE" });
			show();
		};
		return row;
	}));
}
document.querySelector("form").onsubmit = async (event) => {
	event.preventDefault();
	const data = Object.fromEntries(new FormData(event.target));
	await fetch("/api/beds", { method: "POST", body: JSON.stringify(data) });
	event.target.elements.name.value = "";
	show();
};
show();
</script></html>`,
};

const COMMAND = {
	"package.json": JSON.stringify({ name: "packlist", type: "module", bin: { packlist: "cli.js" } }),
	"README.md": "# packlist\n\nWhat to pack. `packlist add <thing>`, `packlist list`, `packlist new`.\n",
	"cli.js": `#!/usr/bin/env node
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
const file = join(homedir(), ".packlist");
const [what, ...rest] = process.argv.slice(2);
if (what === "add") {
	appendFileSync(file, rest.join(" ") + "\\n");
	console.log("\\x1b[32m✓\\x1b[0m " + rest.join(" "));
} else if (what === "list") console.log(existsSync(file) ? readFileSync(file, "utf8").trim() : "Nothing to pack.");
else if (what === "new") {
	const ask = createInterface({ input: process.stdin, output: process.stdout });
	const where = await ask.question("Where to? ");
	const days = await ask.question("How many days? ");
	ask.close();
	console.log("A list for " + where + ", " + days + " days.");
} else if (what === "--help") console.log("packlist add | list | new");
else {
	console.error("I don't know " + what);
	process.exit(2);
}
`,
};

const SERVICE = {
	"package.json": JSON.stringify({ name: "tides", type: "module", scripts: { start: "node index.js" } }),
	"index.js": `import { createServer } from "node:http";
const seen = [];
createServer(async (request, response) => {
	const send = (status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
	if (request.url === "/health") return send(200, { up: true });
	if (request.url === "/tides" && request.method === "POST") {
		let body = "";
		for await (const chunk of request) body += chunk;
		seen.push(JSON.parse(body));
		return send(201, { count: seen.length });
	}
	if (request.url === "/tides") return send(200, seen);
	if (request.url === "/out") return send(200, { out: await fetch("https://example.com").then((a) => a.status, (e) => e.cause?.code) });
	send(404, { error: "no such place" });
}).listen(4101, () => console.log("tides on 4101"));
`,
};

const LIBRARY = {
	"package.json": JSON.stringify({ name: "slugs", type: "module", exports: "./index.js" }),
	"README.md": "# slugs\n\n`slug(text)` for an address.\n",
	"index.js": `export const slug = (text) => text.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");\n`,
};

export const FILES = { web: WEB, command: COMMAND, service: SERVICE, library: LIBRARY };

/** One that is there already; it stays. */
export function projectAt(root: string) {
	const git = async (...args: string[]) => (await promisify(execFile)("git", ["-C", root, ...args])).stdout.trim();
	const write = async (name: string, text: string) => {
		await mkdir(dirname(join(root, name)), { recursive: true });
		await writeFile(join(root, name), text);
	};
	return { root, git, write, gone: async () => {} };
}

export async function project(files: Readonly<Record<string, string>>) {
	const top = await realpath(await mkdtemp(join(tmpdir(), "try-")));
	const { root, git, write } = projectAt(join(top, "project"));
	for (const [name, text] of Object.entries(files)) await write(name, text);
	await git("init", "-q", "-b", "main");
	await git("config", "user.name", "Ann");
	await git("config", "user.email", "ann@example.com");
	await git("add", ".");
	await git("commit", "-qm", "As it was");
	return { root, git, write, gone: () => rm(top, { recursive: true, force: true }) };
}
