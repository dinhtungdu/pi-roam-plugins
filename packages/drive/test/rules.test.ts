// What is decided without starting anything: how a project starts, whose a process is, what a terminal shows, what is
// kept of words, and how a film is timed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { found, worthReading } from "../find.ts";
import { without } from "../hands/apart.ts";
import { timed } from "../hands/film.ts";
import { oursOf, processesIn } from "../hands/processes.ts";
import { Screen } from "../hands/screen.ts";
import { bytesOf } from "../hands/terminal.ts";

/** The plans of a project with these files, in short. */
const plansOf = (files: Readonly<Record<string, string>>) => {
	const names = Object.keys(files);
	const read = new Map(worthReading(names).map((name) => [name, files[name] ?? ""]));
	return found({ names: new Set(names), texts: read });
};
const short = (files: Readonly<Record<string, string>>) =>
	plansOf(files).plans.map(({ plan: { surface, folder, prepare, run, open } }) =>
		[surface, folder, ...prepare, ...run, open].join(" | "),
	);

describe("how a project starts", () => {
	it("is read from its scripts, with its port told the way its tool takes it", () => {
		const app = (scripts: object, needs: object, more: object = {}) =>
			JSON.stringify({ name: "shop", scripts, dependencies: needs, ...more });
		assert.deepEqual(
			short({ "package.json": app({ dev: "vite" }, { react: "1", "react-dom": "1" }), "pnpm-lock.yaml": "" }),
			["web |  | pnpm run dev --port {port} --strictPort --host 127.0.0.1 | /"],
		);
		assert.deepEqual(short({ "package.json": app({ dev: "next dev", start: "next start" }, { next: "1" }) }), [
			"web |  | npm run dev -- -p {port} | /",
			"web |  | npm run start -- -p {port} | /",
		]);
		assert.deepEqual(short({ "package.json": app({ start: "node api.js" }, { express: "1" }) }), [
			"service |  | npm run start | /",
		]);
		assert.deepEqual(
			short({ "package.json": JSON.stringify({ name: "@a/fmt", bin: "dist/cli.js", scripts: { build: "tsc" } }) }),
			["command |  | npm run build | fmt --help"],
		);
		assert.deepEqual(short({ "package.json": JSON.stringify({ name: "slugs", main: "index.js" }) }), [
			"library |  | ",
		]);
	});

	it("is found in each package of a repository of several, what a person sees first", () => {
		const files = {
			"package.json": JSON.stringify({ workspaces: ["apps/*", "packages/*"], scripts: { test: "vitest" } }),
			"apps/api/package.json": JSON.stringify({
				scripts: { dev: "tsx src/main.ts" },
				dependencies: { fastify: "1" },
			}),
			"apps/web/package.json": JSON.stringify({ scripts: { dev: "astro dev" }, dependencies: { astro: "1" } }),
			"packages/ui/package.json": JSON.stringify({ exports: "./index.ts" }),
			"packages/ui/test/fixtures/package.json": JSON.stringify({ scripts: { dev: "no" } }),
		};
		assert.deepEqual(short(files), [
			"web | apps/web | npm run dev -- --port {port} | /",
			"service | apps/api | npm run dev | /",
			"library | packages/ui | ",
		]);
		assert.match(plansOf(files).first[0] ?? "", /dependencies aren't installed/);
	});

	it("is known of other languages by their customs", () => {
		assert.deepEqual(short({ "manage.py": "", ".venv/bin/python": "" }), [
			"web |  | .venv/bin/python manage.py migrate | .venv/bin/python manage.py runserver 127.0.0.1:{port} --noreload | /",
		]);
		assert.deepEqual(short({ "app/main.py": "api = FastAPI()\n", "pyproject.toml": '[project]\nname = "x"\n' }), [
			"service |  | python3 -m uvicorn app.main:api --port {port} | /docs",
		]);
		assert.deepEqual(
			short({ "go.mod": "module example.com/tide\n", "main.go": 'package main\nimport "net/http"\n' }),
			["service |  | go build -o {bin}/tide ./ | tide | /"],
		);
		assert.deepEqual(short({ "Cargo.toml": '[package]\nname = "tide"\n', "src/main.rs": "" }), [
			"command |  | cargo build --offline | target/debug/tide --help",
		]);
		assert.deepEqual(short({ "index.html": "", "README.md": "# A page" }), ["web |  | {static} | /"]);
		assert.deepEqual(short({ "mix.exs": "defp deps, do: []" }), ["library |  | mix compile | "]);
		assert.deepEqual(short({ "mix.exs": '{:phoenix, "~> 1.8"}' }), ["web |  | mix phx.server | /"]);
		assert.deepEqual(
			short({ "todo.sh": "", "install.sh": "", "x.sh": "", "README.md": "```sh\n./install.sh\ntodo.sh ls\n```" }),
			["command |  | "],
		);
		assert.deepEqual(short({ Makefile: "test:\n\ttrue\nrun: build\n\t./x\n" }), ["web |  | make run | /"]);
	});

	it("is a Pi of their own for plugins of Pi Roam", () => {
		const plugin = JSON.stringify({ devDependencies: { "@earendil-works/pi-roam": "1.11.0" } });
		const files = {
			"package.json": "{}",
			node_modules: "",
			"packages/tide/plugin.json": "{}",
			"packages/tide/package.json": plugin,
			"packages/tide/test/fixtures/plugin.json": "{}",
		};
		const [{ surface = "", prepare = [], run = [] } = {}] = plansOf(files).plans.map(({ plan }) => plan);
		assert.equal(surface, "web");
		assert.match(prepare[0] ?? "", /^for each in packages\/\*\/plugin\.json; .* > \{data\}\/pi\.json$/);
		assert.match(run[0] ?? "", /pi-roam\.js server --dir \{data\} --port \{port\}$/);
		assert.match(plansOf({ ...files, "plugin.json": "{}" }).plans[0]?.plan.prepare[0] ?? "", /in .*plugin\.json/);
	});

	it("says what isn't installed only where something needs it", () => {
		const tools = JSON.stringify({ devDependencies: { prettier: "3" }, scripts: { fix: "prettier -w ." } });
		const python = '[project]\nname = "tide"\n[project.scripts]\ntide = "tide:main"\n';
		assert.match(
			plansOf({ "package.json": tools, "pyproject.toml": python }).first.join("|"),
			/^There is no \.venv[^|]*$/,
		);
		assert.deepEqual(plansOf({ "package.json": tools, "pyproject.toml": python, ".venv/bin/python": "" }).first, []);
	});

	it("says what can't be tried here, and what its README says", () => {
		const { first, says, plans } = plansOf({
			"package.json": JSON.stringify({ dependencies: { "react-native": "1" } }),
			"README.md": "# App\n```sh\nnpm ci\nnpm run ios\n```\n",
			"compose.yaml": "services:\n  db:\n    image: postgres\n  mail:\n    image: x\n",
			node_modules: "",
		});
		assert.equal(plans.length, 0);
		assert.match(first.join("\n"), /an app for phones[\s\S]*Containers aren't started here/);
		assert.deepEqual(says, ["compose.yaml: db, mail", "README.md: npm ci ⏎ npm run ios"]);
	});
});

it("knows its processes by their folder, their starter and their group, and never its own", () => {
	const line = (pid: number, parent: number, group: number, args: string) =>
		`${pid} ${parent} ${group} Sat Dec 26 08:00:00 2026 ${args}`;
	const all = processesIn(
		[
			line(1, 0, 1, "launchd"),
			line(10, 1, 10, "pi"),
			line(20, 10, 20, "node main.ts hold"),
			line(30, 20, 30, "sh -c npm run dev"),
			line(31, 30, 30, "node server.js"),
			line(32, 1, 30, "left in the group"),
			line(40, 1, 40, "chrome --user-data-dir=/tmp/drive-a/browser"),
			line(41, 40, 40, "chrome --type=renderer"),
			line(50, 1, 50, "node server.js"),
			line(60, 1, 60, "sleep 9"),
		].join("\n"),
	);
	const since = "Sat Dec 26 08:00:00 2026";
	const pids = (known: { pid: number; since: string }[]) =>
		oursOf(all, known, "/tmp/drive-a", new Set(), 20)
			.map(({ pid }) => pid)
			.sort((a, b) => a - b);
	assert.deepEqual(pids([{ pid: 30, since }]), [30, 31, 32, 40, 41], "another project's server stays");
	assert.deepEqual(
		pids([{ pid: 60, since: "Fri Dec 25 08:00:00 2026" }]),
		[40, 41],
		"a number given again is another's",
	);
	assert.deepEqual(
		pids([
			{ pid: 10, since },
			{ pid: 20, since },
		]),
		[40, 41],
		"what follows it stays, and who began that",
	);
});

describe("a terminal's screen", () => {
	const shown = (text: string, cols = 20, rows = 5) => {
		const screen = new Screen(cols, rows);
		for (const part of text.match(/[\s\S]{1,3}/g) ?? []) screen.write(part);
		return screen.lines();
	};
	it("shows what programs draw", () => {
		assert.deepEqual(shown("one\r\ntwo\x1b[1A\x1b[2K\rONE"), ["ONE", "two"]);
		assert.deepEqual(shown("\x1b[31mred\x1b[0m and \x1b[38;5;200mpink\x1b[m"), ["red and pink"]);
		assert.deepEqual(shown("1\r\n2\r\n3\r\n4\r\n5\r\n6"), ["2", "3", "4", "5", "6"]);
		assert.deepEqual(shown("kept\x1b[?1049h\x1b[Hmenu\x1b[?1049l!"), ["kept!"]);
		assert.deepEqual(shown("\x1b]0;title\x07日本 ok"), ["日本 ok"]);
		assert.deepEqual(shown("a\r\nb\r\nc\x1b[2;3r\x1b[2;1H\x1b[Mx"), ["a", "x"]);
	});
	it("draws it for a picture, with nothing of it taken for the page's own", () => {
		const screen = new Screen(12, 1);
		screen.write("\x1b[1;32m<b>&\x1b[0m");
		assert.match(screen.html(), /^<span style="color:#7ee787;font-weight:700">&#60;b&#62;&#38;<\/span>/);
	});
	it("is sent keys by what they are called", () => {
		assert.equal(bytesOf("Control+C"), "\x03");
		assert.equal(bytesOf("ArrowDown"), "\x1b[B");
		assert.equal(bytesOf("ArrowDown", true), "\x1bOB");
		assert.equal(bytesOf("Hyper+Q"), undefined);
	});
});

it("keeps no secrets of the words it writes down, but for its own made-up addresses", () => {
	const key = ["sk", "live", "a1b2c3d4e5f6a7b8"].join("_");
	assert.equal(without(`key ${key}.`), "key •••.");
	assert.equal(without("postgres://ann:hunter2222@db.example.com/live"), "postgres://ann:•••@db.example.com/live");
	assert.equal(without('{"password": "correct-horse"}'), '{"password": "•••"}');
	assert.equal(without("Authorization: Bearer abcdefgh12345678"), "Authorization: Bearer •••");
	const link = "Open http://127.0.0.1:4000/sign-in?token=abcdefgh12345678";
	assert.equal(without(link), link);
	assert.equal(without("Passwords need 8 letters"), "Passwords need 8 letters");
});

it("cuts waiting short in a film, and knows where each moment went", () => {
	const { shown, moment } = timed([
		{ file: "a", at: 0 },
		{ file: "b", at: 100 },
		{ file: "c", at: 30_100 },
	]);
	assert.deepEqual(
		shown.map((one) => Number(one.for.toFixed(2))),
		[0.1, 0.9, 1.6],
	);
	assert.equal(Number(moment(100).toFixed(2)), 0.1);
	assert.equal(Number(moment(20_000).toFixed(2)), 1);
	assert.equal(Number(moment(30_100).toFixed(2)), 1);
	const long = timed(Array.from({ length: 400 }, (_, n) => ({ file: `${n}`, at: n * 1_000 })));
	assert.ok(long.shown.reduce((sum, one) => sum + one.for, 0) <= 75.1);
});

it("has the same file as the others for where a session works", async () => {
	const [own, theirs] = await Promise.all(
		["../where.ts", "../../worktrees/where.ts"].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
	);
	assert.equal(own, theirs);
});
