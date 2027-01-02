// Coffee on the server: the collection for the page and the agents' tools, the routes for a bean's photo, and the reading
// of a bag. A photo lies in `<data>/tung.coffee/<id>.jpg`, never beside the code. A bag (a photo, a link or words) is handed
// to the barista, Coffee's assistant in Assistants (`barista.ts`): he fills the bean in with `save_bean` in the background,
// and the page shows the fields as they land. Without Assistants the bean stays as it is.
import { mkdir, open, stat, writeFile } from "node:fs/promises";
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
import { Cast, HandOff } from "./assistants.ts";
import { BARISTA, BARISTA_ID } from "./barista.ts";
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
	contribute(host, coffeePlugin.id("barista"), (self) => self.contribute(Cast, BARISTA));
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
				// A change of a known bean ends its reading: the barista's save is the answer to it.
				saveBean: async (change, ctx) => ({
					id: await saved(store, "bean", change.id === undefined ? change : { ...change, reading: false }, ctx),
				}),
				saveRecipe: async (change, ctx) => ({ id: await saved(store, "recipe", change, ctx) }),
				saveBrew: async (change, ctx) => ({ id: await saved(store, "brew", change, ctx) }),
				remove: async ({ part, id }, ctx) => {
					await store.drop({ part, id }, ctx);
					return null;
				},
				readBag: async ({ id }, ctx) => {
					const bean = await oneOf(store, "bean", id, ctx);
					if (bean !== undefined && bean.photo !== "")
						readLater(runtime.value, principal, id, { photo: bean.photo });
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
				addFrom: async ({ text }, ctx) => {
					if (principal.kind !== "person") throw forbidden("coffee: only a person adds a bean this way");
					const id = await saved(store, "bean", {}, ctx);
					readLater(runtime.value, principal, id, { text });
					return { id };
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

/** As long as the barista is waited for before the bean shows as read: with Assistants off a hand-off never ends. */
const HANDED_WITHIN = 60_000;

/**
 * Hands bean `id`'s bag (its photo, or a link or words) to the barista, as `principal`, marking it `reading` until he saves it
 * (`saveBean`), or until the hand-off failed.
 */
function readLater(
	runtime: ServerRuntime,
	principal: PiRoamPrincipal,
	id: string,
	bag: { readonly photo: string } | { readonly text: string },
): void {
	const as = <T>(run: (ctx: Ctx) => Promise<T>) => runtime.host.root(run, BACKGROUND_CONTEXT, { principal });
	const done = () =>
		runtime.host
			.root(async (own) => saved(await own.get(Store, {}), "bean", { id, reading: false }, own), BACKGROUND_CONTEXT)
			.catch(() => undefined);
	void (async () => {
		await runtime.host.root(
			async (own) => saved(await own.get(Store, {}), "bean", { id, reading: true }, own),
			BACKGROUND_CONTEXT,
		);
		const path = "photo" in bag ? join(folderOf(runtime.dataDir), `${bag.photo}.jpg`) : "";
		const text =
			"photo" in bag
				? `Read the photo of this coffee bag and fill in bean ${id} with save_bean.`
				: `Fill in bean ${id} with save_bean from this, looking it up where it helps:\n\n${bag.text}`;
		const handed = as(async (ctx) =>
			(await ctx.get(HandOff, {})).give(
				{
					assistant: BARISTA_ID,
					text: `${text}\nFill only what is empty; answer in a line.`,
					files: path === "" ? [] : [{ path, name: "bag.jpg" }],
				},
				ctx,
			),
		);
		const given = await Promise.race([
			handed.catch(() => false),
			new Promise<false>((resolve) => setTimeout(() => resolve(false), HANDED_WITHIN).unref()),
		]);
		if (!given) await done();
	})().catch(done);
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
						if (given === "") readLater(runtime.value, principal, id, { photo });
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
