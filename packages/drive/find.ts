// How a project starts, out of its own files: package scripts, a Procfile, a Makefile, what its languages do by custom.
// Values in, values out; `Seen` says which files are looked at.
import type { Plan } from "./contract.ts";

/** The files of a project by their path below it, with the text of those that say how it starts. */
export type Seen = {
	readonly names: ReadonlySet<string>;
	readonly texts: ReadonlyMap<string, string>;
};
export type Suggestion = { readonly plan: Plan; readonly because: string };
type Package = {
	readonly name?: string;
	readonly scripts?: Readonly<Record<string, string>>;
	readonly bin?: string | Readonly<Record<string, string>>;
	readonly main?: string;
	readonly exports?: unknown;
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly devDependencies?: Readonly<Record<string, string>>;
	readonly workspaces?: unknown;
};

const SAYS =
	/(^|\/)(package\.json|README(\.\w+)?|Procfile(\.dev)?|Makefile|justfile|Dockerfile|(docker-)?compose\.ya?ml|pyproject\.toml|requirements\.txt|mix\.exs|go\.mod|Cargo\.toml|main\.(py|go)|app\.py)$/i;
const OUT = /(^|\/)(node_modules|vendor|test|tests|__tests__|fixtures|examples?|docs?|dist|build|\.\w[^/]*)\//;
/** The files worth reading, nearest to the top first. */
export const worthReading = (names: readonly string[]): string[] =>
	names
		.filter((name) => SAYS.test(name) && !OUT.test(name) && name.split("/").length <= 5)
		.sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
		.slice(0, 40);

const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const inside = (folder: string, name: string) => (folder === "" ? name : `${folder}/${name}`);

const PAGES =
	/^(react-dom|vue|svelte|@sveltejs\/kit|next|nuxt|astro|vite|preact|solid-js|lit|@angular\/core|gatsby|parcel|@remix-run\/.*|htmx\.org|ejs|pug|handlebars|@11ty\/eleventy)$/;
const SERVICES = /^(express|fastify|koa|hono|@nestjs\/core|@hapi\/hapi|restify|polka|h3|@trpc\/server|graphql-yoga)$/;
const PI = "@earendil-works/pi-roam";
/** Surfaces nobody here can touch. */
const NOT_HERE: Readonly<Record<string, string>> = {
	"react-native": "It is an app for phones: that needs a phone or its simulator, and can't be tried here.",
	electron: "It is a program with windows of its own: only its pages could be tried here, not the program.",
};
/** How a dev server is told its port, where it doesn't heed PORT. */
const PORT_WAYS: readonly (readonly [tool: RegExp, how: string])[] = [
	[/\bvite\b(?!st)|\bvite dev\b|svelte-kit/, "--port {port} --strictPort --host 127.0.0.1"],
	[/\b(next|gatsby)\b/, "-p {port}"],
	[/\b(astro|nuxi?|ng serve|webpack(-dev-server)?|eleventy|storybook|remix|wrangler)\b/, "--port {port}"],
	[/\bparcel\b/, "--port {port}"],
];
const STARTS = ["dev", "start", "serve", "develop", "preview", "web"];

const plan = (surface: Plan["surface"], folder: string, more: Partial<Plan>): Plan => ({
	surface,
	folder,
	prepare: [],
	run: [],
	env: {},
	open: surface === "web" || surface === "service" ? "/" : "",
	shows: "",
	...more,
});

function parsed(text: string): Package | undefined {
	try {
		const value: unknown = JSON.parse(text);
		return typeof value === "object" && value !== null ? (value as Package) : undefined;
	} catch {
		return undefined;
	}
}

function ofPackage(path: string, { names, texts }: Seen): { all: Suggestion[]; first: string[] } {
	const found = parsed(texts.get(path) ?? "");
	if (found === undefined) return { all: [], first: [] };
	const folder = folderOf(path);
	const has = (name: string) => names.has(inside(folder, name));
	const needs = Object.keys({ ...found.dependencies, ...found.devDependencies });
	const scripts = found.scripts ?? {};
	const runner = names.has("pnpm-lock.yaml")
		? "pnpm"
		: names.has("yarn.lock")
			? "yarn"
			: names.has("bun.lock") || names.has("bun.lockb")
				? "bun"
				: "npm";
	const first = needs.flatMap((name) => (NOT_HERE[name] === undefined ? [] : [NOT_HERE[name]]));
	const all: Suggestion[] = [];

	const htmlHere = [...names].some((name) => name.startsWith(folder) && !OUT.test(name) && /\.html$/.test(name));
	for (const name of STARTS.filter((each) => scripts[each] !== undefined)) {
		const script = scripts[name] ?? "";
		// One that runs its packages' own: those are listed by themselves.
		if (
			/\b(turbo|lerna|nx)\b|--workspaces|--filter|concurrently/.test(script) &&
			found.workspaces !== undefined &&
			all.length > 0
		)
			continue;
		const isPage = needs.some((each) => PAGES.test(each)) || (htmlHere && !needs.some((each) => SERVICES.test(each)));
		const how = PORT_WAYS.find(([tool]) => tool.test(script))?.[1];
		const run = `${runner} run ${name}${how === undefined ? "" : `${runner === "npm" ? " --" : ""} ${how}`}`;
		all.push({
			plan: plan(isPage ? "web" : "service", folder, { run: [run] }),
			because: `${path}: "${name}": ${script}`,
		});
	}

	const bins =
		typeof found.bin === "string" ? { [found.name?.split("/").at(-1) ?? ""]: found.bin } : (found.bin ?? {});
	const [[command, file] = []] = Object.entries(bins);
	if (command !== undefined && file !== undefined) {
		const isBuilt = has(file.replace(/^\.\//, ""));
		const prepare = !isBuilt && scripts.build !== undefined ? [`${runner} run build`] : [];
		all.push({
			plan: plan("command", folder, { prepare, open: `${command} --help` }),
			because: `${path}: "bin": ${command}`,
		});
	} else if (all.length === 0 && (found.exports !== undefined || found.main !== undefined)) {
		const prepare = scripts.build === undefined ? [] : [`${runner} run build`];
		all.push({
			plan: plan("library", folder, { prepare }),
			because: `${path}: "${found.exports === undefined ? "main" : "exports"}"`,
		});
	}
	return { all, first };
}

function ofOthers({ names, texts }: Seen): Suggestion[] {
	const all: Suggestion[] = [];
	const add = (because: string, surface: Plan["surface"], more: Partial<Plan>, folder = "") =>
		all.push({ plan: plan(surface, folder, more), because });
	const text = (name: string) => texts.get(name) ?? "";
	const python = names.has(".venv/bin/python")
		? ".venv/bin/python"
		: names.has("venv/bin/python")
			? "venv/bin/python"
			: "python3";

	for (const name of ["Procfile.dev", "Procfile"]) {
		const [, web] = /^web:\s*(.+)$/m.exec(text(name)) ?? [];
		if (web !== undefined) add(`${name}: web`, "web", { run: [web.replaceAll("$PORT", "{port}")] });
	}
	for (const path of names)
		if (/(^|\/)manage\.py$/.test(path) && !OUT.test(path))
			add(
				path,
				"web",
				{
					prepare: [`${python} manage.py migrate`],
					run: [`${python} manage.py runserver 127.0.0.1:{port} --noreload`],
				},
				folderOf(path),
			);
	const asks = `${text("pyproject.toml")}\n${text("requirements.txt")}`.toLowerCase();
	for (const [path, code] of texts) {
		if (!path.endsWith(".py") || !/^(src\/)?(\w+\/)?(main|app)\.py$/.test(path)) continue;
		const [, app] = /^(\w+)\s*=\s*FastAPI\(/m.exec(code) ?? [];
		const module = path.replace(/\.py$/, "").replaceAll("/", ".");
		if (app !== undefined)
			add(`${path}: FastAPI`, "service", {
				run: [`${python} -m uvicorn ${module}:${app} --port {port}`],
				open: "/docs",
			});
		else if (/Flask\(/.test(code))
			add(`${path}: Flask`, "web", { run: [`${python} -m flask --app ${module} run --port {port}`] });
	}
	const [, script] = /\[project\.scripts\]\s*\n\s*"?([\w-]+)"?\s*=/.exec(text("pyproject.toml")) ?? [];
	if (script !== undefined) add(`pyproject.toml: ${script}`, "command", { open: `${script} --help` });
	else if (all.length === 0 && asks.includes("[project]")) add("pyproject.toml", "library", {});

	if (names.has("bin/rails"))
		add("bin/rails", "web", { prepare: ["bin/rails db:prepare"], run: ["bin/rails server -p {port} -b 127.0.0.1"] });
	if (names.has("artisan")) add("artisan", "web", { run: ["php artisan serve --port={port}"] });
	const goName = /^module\s+(\S+)/m.exec(text("go.mod"))?.[1]?.split("/").at(-1);
	if (goName !== undefined) {
		const mains = [...texts].filter(([path, code]) => path.endsWith("main.go") && /^package main/m.test(code));
		for (const [path, code] of mains) {
			const folder = folderOf(path);
			const name = folder.split("/").at(-1) || goName;
			const isServer = /net\/http|gin-gonic|labstack\/echo|gofiber/.test(code);
			const prepare = [`go build -o {bin}/${name} ./${folder}`];
			add(path, isServer ? "service" : "command", {
				prepare,
				...(isServer ? { run: [name] } : { open: `${name} --help` }),
			});
		}
		if (mains.length === 0) add("go.mod", "library", { open: "go vet ./..." });
	}
	const crate = /^name\s*=\s*"([^"]+)"/m.exec(text("Cargo.toml"))?.[1];
	if (crate !== undefined && names.has("src/main.rs"))
		add("Cargo.toml", "command", { prepare: ["cargo build --offline"], open: `target/debug/${crate} --help` });
	const mix = text("mix.exs");
	if (/:phoenix\b/.test(mix)) add("mix.exs: Phoenix", "web", { run: ["mix phx.server"] });
	else if (mix !== "") add("mix.exs", "library", { prepare: ["mix compile"] });
	for (const path of names)
		if (SCRIPT.test(path) && !CHORE.test(path) && shownBy(texts).includes(path))
			add(path, "command", {}, folderOf(path));
	const homes = new Set(
		[...names]
			.filter((path) => /(^|\/)plugin\.json$/.test(path) && !OUT.test(path))
			.map((path) => folderOf(folderOf(path))),
	);
	if (
		homes.size > 0 &&
		names.has("node_modules") &&
		[...texts].some(([path, code]) => path.endsWith("package.json") && code.includes(`"${PI}"`))
	) {
		const all = [...homes].map((home) =>
			names.has("plugin.json") && home === "" ? "plugin.json" : inside(home, "*/plugin.json"),
		);
		add("plugin.json: plugins of Pi Roam, in a Pi of their own. To sign in, go to the link its log shows", "web", {
			prepare: [
				`for each in ${all.join(" ")}; do each=\${each%plugin.json}; printf ',"%s"' "$PWD/\${each%/}"; done | sed 's/^,//;s/.*/{"plugins":{"sources":[&]}}/' > {data}/pi.json`,
			],
			run: [`node node_modules/${PI}/dist/pi-roam.js server --dir {data} --port {port}`],
		});
	}
	const [, target] = /^(dev|run|start|serve)\s*:(?!=)/m.exec(text("Makefile")) ?? [];
	if (target !== undefined) add(`Makefile: ${target}`, "web", { run: [`make ${target}`] });
	return all;
}

/** A script at the top that people run, by its README; and those only its makers do. */
const SCRIPT = /^[\w.-]+\.(sh|bash|zsh|rb|pl)$/;
const CHORE =
	/^(install|uninstall|setup|build|test|run[-_]?tests?|deploy|release|publish|bootstrap|configure|update|clean|ci)\b/i;
const shownBy = (texts: Seen["texts"]): string =>
	[...texts]
		.filter(([path]) => /^README/i.test(path))
		.flatMap(([, text]) => [...text.matchAll(/```\w*\n([\s\S]*?)```/g)].map(([, code = ""]) => code))
		.join("\n");

/** The commands a README shows, and how a container is told to begin. */
function saidIn({ texts }: Seen): string[] {
	const says: string[] = [];
	for (const [path, text] of texts) {
		if (/(^|\/)README/i.test(path) && path.split("/").length <= 3) {
			const blocks = [...text.matchAll(/```(?:sh|bash|shell|console|zsh)?\n([\s\S]*?)```/g)].map(([, code = ""]) =>
				code.trim(),
			);
			if (blocks.length > 0)
				says.push(
					`${path}: ${blocks
						.join(" ⏎ ")
						.replace(/\s*\n\s*/g, " ⏎ ")
						.slice(0, 900)}`,
				);
			else says.push(`${path}: ${text.replace(/\s+/g, " ").slice(0, 400)}`);
		}
		if (/justfile$/i.test(path)) {
			const recipe = /^@?((?:dev|run|start|serve)\b[^\n]*:[^\n]*(?:\n[ \t]+[^\n]+)+)/m.exec(text)?.[1];
			if (recipe !== undefined) says.push(`${path}: ${recipe.replace(/\s*\n\s*/g, " ⏎ ").slice(0, 400)}`);
		}
		if (/Dockerfile$/.test(path)) {
			const last = text.match(/^(CMD|ENTRYPOINT)\s+.+$/gm)?.at(-1);
			if (last !== undefined) says.push(`${path}: ${last}`);
		}
		if (/compose\.ya?ml$/.test(path)) {
			const services = /^services:\s*\n([\s\S]*?)(?=^\S|$(?![\s\S]))/m.exec(text)?.[1] ?? "";
			says.push(`${path}: ${[...services.matchAll(/^ {2}([\w-]+):/gm)].map(([, name]) => name).join(", ")}`);
		}
	}
	return says.slice(0, 8);
}

export function found(seen: Seen): { plans: Suggestion[]; first: string[]; says: string[] } {
	const packages = [...seen.texts.keys()].filter((path) => /(^|\/)package\.json$/.test(path));
	const each = packages.map((path) => ofPackage(path, seen));
	const first = new Set(each.flatMap((one) => one.first));
	const wants = packages.some((path, nth) => {
		const one = parsed(seen.texts.get(path) ?? "");
		// One that only holds tools for the code around it starts nothing.
		if (each[nth]?.all.length === 0) return false;
		return one !== undefined && Object.keys({ ...one.dependencies, ...one.devDependencies }).length > 0;
	});
	if (wants && !seen.names.has("node_modules"))
		first.add(
			"Its dependencies aren't installed here. Install them in your own folder first: an app under way has no internet.",
		);
	const isPython =
		/^\s*(\[project\]|\[tool\.poetry\])/m.test(seen.texts.get("pyproject.toml") ?? "") ||
		seen.names.has("requirements.txt");
	if (isPython && ![".venv/bin/python", "venv/bin/python"].some((name) => seen.names.has(name)))
		first.add(
			"There is no .venv with its Python packages here. If it needs any, make one in your own folder first (`uv sync`, or `python3 -m venv .venv` and pip): an app under way has no internet.",
		);
	if ([...seen.names].some((name) => /(^|\/)(docker-)?compose\.ya?ml$/.test(name)))
		first.add(
			"It has a compose file. Containers aren't started here: what it needs from them, such as a database, has to run without them or is not tried.",
		);
	const plans = [...each.flatMap((one) => one.all), ...ofOthers(seen)];
	const pages =
		seen.names.has("index.html") &&
		!plans.some(({ plan: { surface, folder } }) => surface === "web" && folder === "");
	if (pages) plans.push({ plan: plan("web", "", { run: ["{static}"] }), because: "index.html" });
	// What a person sees goes before what other programs ask.
	const order = ["web", "service", "command", "library"];
	plans.sort((a, b) => order.indexOf(a.plan.surface) - order.indexOf(b.plan.surface));
	return { plans: plans.slice(0, 12), first: [...first], says: saidIn(seen) };
}
