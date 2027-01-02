// Coffee on the server: the collection for the page and the agents' tools, the routes for a bean's photo, and the reading
// of a bag. A photo lies in `<data>/tung.coffee/<id>.jpg`, never beside the code. A bag is read by Claude Code on this
// Mac (`claude -p`, a small model, the Read tool only, in the photos' folder): it fills a new bean's empty fields in the
// background, and the page shows them as they land.
import { spawn } from "node:child_process";
import { mkdir, open, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	constant,
	contribute,
	defineFacet,
	deny,
	type FacetHost,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { Http, type HttpRequest, type HttpResponse, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { companion } from "./companion.ts";
import {
	type Bean,
	type Brew,
	Coffee,
	CoffeeToolsKind,
	type Collection,
	MAX_PHOTO,
	PHOTO_PATH,
	type Recipe,
	SWITCHES,
} from "./contract.ts";
import { BUTTON, command, hold, serveLita, WORKING } from "./lita.ts";
import { machineOf, problemOf } from "./machine.ts";
import { coffeePlugin } from "./plugin.ts";
import {
	DEFAULTS,
	type Held,
	NEW_BEAN,
	NEW_BREW,
	NEW_LITA,
	NEW_RECIPE,
	oneOf,
	type Part,
	recordOf,
	Store,
	saved,
	serveStore,
} from "./store.ts";

const Switches = coffeePlugin.thingValue(CoffeeToolsKind, "switches", switchesValue(SWITCHES));
/** As many of each as anyone looks through. */
const MOST = 2000;

export default defineFacet((host) => {
	serveStore(host);
	serveToolSwitches(host, CoffeeToolsKind, SWITCHES, Switches);
	serveRoutes(host);
	serveLita(host);
	host.serve(
		Coffee,
		(_params, principal, _admitted, self) => {
			const store = self.get(Store, {});
			// Starting, stopping and sending to the machine are a person's alone: an agent may shape a recipe, never run the machine.
			const person = () => {
				if (principal.kind !== "person") throw forbidden("coffee: only a person runs the Lita");
			};
			const runtime = self.registry(ServerRuntime);
			const live = (part: Part) => self.liveQuery(store.rows.of, { part }, { first: MOST });
			const everything = async (ctx: Ctx): Promise<Collection> => {
				const all = async <P extends Part>(part: P) =>
					(await store.rows.of.page({ part }, MOST, ctx)).items.map((row) => recordOf(row, DEFAULTS[part]));
				return {
					beans: (await all("bean")) as Bean[],
					recipes: (await all("recipe")) as Recipe[],
					brews: (await all("brew")) as Brew[],
				};
			};
			return {
				beans: self.derive([live("bean")], ([{ rows }]) => rows.map((row) => recordOf(row, NEW_BEAN) as Bean)),
				recipes: self.derive([live("recipe")], ([{ rows }]) =>
					rows.map((row) => recordOf(row, NEW_RECIPE) as Recipe),
				),
				brews: self.derive([live("brew")], ([{ rows }]) => rows.map((row) => recordOf(row, NEW_BREW) as Brew)),
				lita: self.derive([live("lita")], ([{ rows }]) => {
					const row = rows[0];
					return row === undefined ? NEW_LITA : (({ id: _id, at: _at, ...now }) => now)(recordOf(row, NEW_LITA));
				}),
				everything: (_args, ctx) => everything(ctx),
				saveBean: async (change, ctx) => ({ id: await saved(store, "bean", change, ctx) }),
				saveRecipe: async (change, ctx) => ({ id: await saved(store, "recipe", change, ctx) }),
				saveBrew: async (change, ctx) => ({ id: await saved(store, "brew", change, ctx) }),
				remove: async ({ part, id }, ctx) => {
					await store.drop({ part, id }, ctx);
					return null;
				},
				readBag: async ({ id }, ctx) => {
					const bean = await oneOf(store, "bean", id, ctx);
					if (bean !== undefined && bean.photo !== "") readLater(runtime.value, id, bean.photo);
					return null;
				},
				shot: async ({ action, recipe }, ctx) => {
					person();
					const machine =
						action === "start" && recipe !== undefined
							? machineOf((await oneOf(store, "recipe", recipe, ctx))?.machine ?? "")
							: undefined;
					if (machine !== undefined && problemOf(machine) !== undefined)
						throw invalid("args", `coffee: ${problemOf(machine)}`);
					await command(
						action,
						machine === undefined ? {} : { key: WORKING, profile: { ...machine, key: WORKING } },
					);
					return null;
				},
				sendProfile: async ({ recipe }, ctx) => {
					person();
					const found = await oneOf(store, "recipe", recipe, ctx);
					const machine = machineOf(found?.machine ?? "");
					if (machine === undefined) throw invalid("args", "coffee: this recipe has no machine profile");
					const problem = problemOf(machine);
					if (problem !== undefined) throw invalid("args", `coffee: ${problem}`);
					await command("write", { key: BUTTON, profile: { ...machine, key: BUTTON } });
					return null;
				},
				hold: async () => {
					await hold();
					return null;
				},
				tare: async () => {
					await command("tare");
					return null;
				},
				companion: async (_args, ctx) => {
					if (principal.kind !== "person") throw forbidden("coffee: only a person opens the companion");
					return { session: await companion(principal.person, ctx) };
				},
			};
		},
		{
			// One person's Pi: he and the agents of his sessions; the agents only through the tools a place gives them.
			admit: (_params, principal) =>
				constant(
					principal.kind === "person" || principal.kind === "worker"
						? allow({})
						: deny("coffee: people and their agents only"),
				),
		},
	);
});

const folderOf = (data: string) => join(data, coffeePlugin.name);

/** Reads the bag in `photo` and fills bean `id`'s empty fields, marking it `reading` meanwhile. */
function readLater(runtime: ServerRuntime, id: string, photo: string): void {
	const as = <T>(run: (store: Held, ctx: Ctx) => Promise<T>) =>
		runtime.host.root(async (own) => run(await own.get(Store, {}), own), BACKGROUND_CONTEXT);
	void (async () => {
		await as((store, ctx) => saved(store, "bean", { id, reading: true }, ctx));
		const found = await readBag(folderOf(runtime.dataDir), `${photo}.jpg`).catch(() => ({}));
		await as(async (store, ctx) => {
			const bean = await oneOf(store, "bean", id, ctx);
			if (bean === undefined) return;
			const filled: Record<string, unknown> = { id, reading: false };
			for (const [name, value] of Object.entries(found)) {
				const now = (bean as Record<string, unknown>)[name];
				if ((now === "" || now === 0) && typeof value === typeof now && value !== "" && value !== 0)
					filled[name] = value;
			}
			await saved(store, "bean", filled, ctx);
		});
	})().catch(() => undefined);
}

const ASK = `Read the photo of a coffee bag in the file FILE (use the Read tool). Answer with one JSON object only, no other words:
{"name": "the coffee's name as the bag says it, e.g. 'Ethiopia Guji Hambela'", "roaster": "", "origin": "country and region",
"process": "washed, natural, honey, anaerobic...", "variety": "", "roast": "light, medium or dark", "roasted": "YYYY-MM-DD roast date",
"notes": "tasting notes, comma separated", "weight": grams as a number, "price": ""}
Leave a field "" (or 0 for weight) when the bag doesn't say it. Keep the bag's own words, Vietnamese or English.`;

/** Where Claude Code is: Pi's own PATH may not have `~/.local/bin`. */
const CLAUDE = [join(homedir(), ".local", "bin", "claude"), "/opt/homebrew/bin/claude", "claude"];

async function readBag(folder: string, file: string): Promise<Record<string, unknown>> {
	let command = "claude";
	for (const each of CLAUDE)
		if (
			await stat(each).then(
				() => true,
				() => false,
			)
		) {
			command = each;
			break;
		}
	const out = await new Promise<string>((resolve, reject) => {
		const child = spawn(
			command,
			["-p", ASK.replace("FILE", file), "--model", "sonnet", "--allowedTools", "Read", "--output-format", "json"],
			{ cwd: folder, stdio: ["ignore", "pipe", "ignore"], timeout: 120_000 },
		);
		let text = "";
		child.stdout.on("data", (chunk: Buffer) => {
			text += chunk.toString();
		});
		child.on("error", reject);
		child.on("close", () => resolve(text));
	});
	const result = String((JSON.parse(out) as { result?: unknown }).result ?? "");
	const json = /\{[\s\S]*\}/.exec(result)?.[0];
	return json === undefined ? {} : (JSON.parse(json) as Record<string, unknown>);
}

function serveRoutes(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, coffeePlugin.id("routes"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const as = <T>(principal: PiRoamPrincipal, run: (store: Held, ctx: Ctx) => Promise<T>) =>
			runtime.value.host.root(async (own) => run(await own.get(Store, {}), own), BACKGROUND_CONTEXT, { principal });
		const personOf = (ctx: Ctx) => {
			const principal = ctx.principal as PiRoamPrincipal | undefined;
			return principal?.kind === "person" ? principal : undefined;
		};
		self.contribute(Http, {
			routes: {
				[`POST ${PHOTO_PATH}`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = personOf(ctx);
						if (principal === undefined) return { kind: "error", status: 403 };
						const chunks: Uint8Array[] = [];
						for await (const chunk of request.body(MAX_PHOTO)) chunks.push(chunk);
						const bytes = Buffer.concat(chunks);
						if (bytes.length === 0) return { kind: "error", status: 400 };
						const photo = uuidv7();
						await mkdir(folderOf(runtime.value.dataDir), { recursive: true, mode: 0o700 });
						await writeFile(join(folderOf(runtime.value.dataDir), `${photo}.jpg`), bytes, { mode: 0o600 });
						const given = request.query.get("bean") ?? "";
						const id = await as(principal, async (store, own) => {
							const bean = given === "" ? undefined : await oneOf(store, "bean", given, own);
							return saved(store, "bean", bean === undefined ? { photo } : { id: bean.id, photo }, own);
						});
						// A new bean's bag is read; a new photo of a known one is only its picture.
						if (given === "") readLater(runtime.value, id, photo);
						return { kind: "json", value: { id } };
					},
				},
				[`GET ${PHOTO_PATH}/:id`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						if (personOf(ctx) === undefined) return { kind: "error", status: 403 };
						const id = request.params.id ?? "";
						if (!/^[\w-]+$/.test(id)) return { kind: "error", status: 404 };
						const path = join(folderOf(runtime.value.dataDir), `${id}.jpg`);
						const size = await stat(path).then(
							(found) => found.size,
							() => -1,
						);
						if (size < 0) return { kind: "error", status: 404 };
						return {
							kind: "bytes",
							mime: "image/jpeg",
							size,
							ranges: true,
							inline: true,
							read: async (offset, length) => {
								const file = await open(path);
								try {
									const buffer = new Uint8Array(Math.min(length, size - offset));
									await file.read(buffer, 0, buffer.length, offset);
									return buffer;
								} finally {
									await file.close();
								}
							},
						};
					},
				},
			},
		});
	});
}
