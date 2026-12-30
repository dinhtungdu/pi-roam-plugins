// Scratch on the server: each person's list, and the routes that take text and files from the page and the phones and
// give files back. A file's bytes lie in `<data>/tung.scratch/<id>`, its row in the store; both go when its time is up,
// which is looked at whenever the list is opened or changed (Pi has no timers, and nobody misses a sweep nobody sees).
import { mkdir, open, rm, stat, writeFile } from "node:fs/promises";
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
	type PersonId,
	type PiRoamPrincipal,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { Http, type HttpRequest, type HttpResponse, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { ADD_PATH, FILE_PATH, type Item, type Kind, MAX_FILE, MyScratch } from "./contract.ts";
import { messages } from "./messages.ts";
import { scratchPlugin } from "./plugin.ts";
import { overAt, type Row, Store, serveStore } from "./store.ts";

/** As long as a message of Pi's may be, in letters of up to four bytes. */
const MAX_TEXT = 4 * 1024 * 1024;

export default defineFacet((host) => {
	serveStore(host);
	serveRoutes(host);
	host.serve(
		MyScratch,
		(_params, principal, _admitted, self) => {
			const person = (principal as { person: PersonId }).person;
			const store = self.get(Store, {});
			const runtime = self.registry(ServerRuntime);
			const sweep = (ctx: Ctx) => swept(store, runtime.value.dataDir, ctx);
			const change = async (id: string, ctx: Ctx, how: (row: Row) => Row) => {
				const row = await oneOf(store, person, id, ctx);
				if (row !== undefined) await store.put(how(row), ctx);
				await sweep(ctx);
				return null;
			};
			return {
				items: self.derive([self.liveQuery(store.items.of, { person }, { first: 500 })], ([{ rows }]) => {
					const now = Date.now();
					return rows
						.filter((row) => row.gone === 0 && !overAt(row, now))
						.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at)
						.map(itemOf);
				}),
				add: async ({ text, secret, from }, ctx) => {
					const id = await added(store, person, { kind: secret ? "secret" : "text", text, from }, ctx);
					await sweep(ctx);
					return { id };
				},
				pin: ({ id, pinned }, ctx) =>
					change(id, ctx, (row) => ({ ...row, pinned: row.kind !== "secret" && pinned })),
				remove: ({ id }, ctx) => change(id, ctx, (row) => ({ ...row, gone: Date.now() })),
				restore: ({ id }, ctx) => change(id, ctx, (row) => ({ ...row, gone: 0 })),
				edit: ({ id, text }, ctx) =>
					change(id, ctx, (row) => (row.kind === "file" || text.trim() === "" ? row : { ...row, text })),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "person" ? allow({}) : deny("scratch: a person's own", messages.message("people")),
				),
		},
	);
});

const itemOf = ({ person: _person, gone: _gone, kind, ...row }: Row): Item => ({ ...row, kind: kind as Kind });

/** What of the store these functions use, held in the remote or in a route's scope. */
type Held = {
	put(row: Row, ctx: Ctx): Promise<unknown>;
	sweep(args: { now: number }, ctx: Ctx): Promise<readonly string[]>;
	items: {
		one: { page(args: { person: PersonId; id: string }, n: number, ctx: Ctx): Promise<{ items: readonly Row[] }> };
	};
};
const oneOf = async (store: Held, person: PersonId, id: string, ctx: Ctx) =>
	(await store.items.one.page({ person, id }, 1, ctx)).items[0];

async function added(
	store: Held,
	person: PersonId,
	item: { kind: Kind; text: string; from: string; name?: string; type?: string; size?: number; id?: string },
	ctx: Ctx,
): Promise<string> {
	const id = item.id ?? uuidv7();
	const { kind, text, from } = item;
	await store.put(
		{
			person,
			id,
			at: Date.now(),
			from,
			kind,
			text,
			name: item.name ?? "",
			type: item.type ?? "",
			size: item.size ?? 0,
			pinned: false,
			gone: 0,
		},
		ctx,
	);
	return id;
}

const folderOf = (data: string) => join(data, scratchPlugin.name);

async function swept(store: Held, data: string, ctx: Ctx): Promise<void> {
	for (const id of await store.sweep({ now: Date.now() }, ctx)) await rm(join(folderOf(data), id), { force: true });
}

function serveRoutes(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, scratchPlugin.id("routes"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const as = <T>(principal: PiRoamPrincipal, run: (store: Held, ctx: Ctx) => Promise<T>) =>
			runtime.value.host.root(async (own) => run(await own.get(Store, {}), own), BACKGROUND_CONTEXT, { principal });
		const personOf = (ctx: Ctx) => {
			const principal = ctx.principal as PiRoamPrincipal | undefined;
			return principal?.kind === "person" ? principal : undefined;
		};
		self.contribute(Http, {
			routes: {
				[`POST ${ADD_PATH}`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = personOf(ctx);
						if (principal === undefined) return { kind: "error", status: 403 };
						const body = jsonOf(await bodyOf(request, MAX_TEXT));
						const text = typeof body?.text === "string" ? body.text : "";
						if (text.trim() === "") return { kind: "error", status: 400 };
						const kind: Kind = body?.secret === true ? "secret" : "text";
						const from = typeof body?.from === "string" ? body.from : "Phone";
						const id = await as(principal, async (store, own) => {
							const id = await added(store, principal.person, { kind, text, from }, own);
							await swept(store, runtime.value.dataDir, own);
							return id;
						});
						return { kind: "json", value: { id } };
					},
				},
				[`POST ${FILE_PATH}`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = personOf(ctx);
						if (principal === undefined) return { kind: "error", status: 403 };
						const name = (request.query.get("name") ?? "").trim() || "File";
						const from = request.query.get("from") ?? "Phone";
						const type = request.headers.get("content-type") ?? "application/octet-stream";
						const bytes = await bodyOf(request, MAX_FILE);
						if (bytes.length === 0) return { kind: "error", status: 400 };
						const id = uuidv7();
						await mkdir(folderOf(runtime.value.dataDir), { recursive: true, mode: 0o700 });
						await writeFile(join(folderOf(runtime.value.dataDir), id), bytes, { mode: 0o600 });
						await as(principal, async (store, own) => {
							await added(
								store,
								principal.person,
								{ id, kind: "file", text: "", from, name, type, size: bytes.length },
								own,
							);
							await swept(store, runtime.value.dataDir, own);
						});
						return { kind: "json", value: { id } };
					},
				},
				[`GET ${FILE_PATH}/:id`]: {
					handler: async (request: HttpRequest, ctx: Ctx): Promise<HttpResponse> => {
						const principal = personOf(ctx);
						if (principal === undefined) return { kind: "error", status: 403 };
						const id = request.params.id ?? "";
						const row = await as(principal, (store, own) => oneOf(store, principal.person, id, own));
						if (row === undefined || row.kind !== "file" || row.gone > 0 || overAt(row, Date.now()))
							return { kind: "error", status: 404 };
						const path = join(folderOf(runtime.value.dataDir), row.id);
						const { size } = await stat(path);
						const inline = request.query.has("inline") && row.type.startsWith("image/");
						return {
							kind: "bytes",
							mime: row.type,
							size,
							ranges: true,
							...(inline ? { inline: true as const } : { download: row.name }),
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

async function bodyOf(request: HttpRequest, max: number): Promise<Buffer> {
	const chunks: Uint8Array[] = [];
	for await (const chunk of request.body(max)) chunks.push(chunk);
	return Buffer.concat(chunks);
}

function jsonOf(body: Buffer): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(body.toString());
		return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
	} catch {
		return undefined;
	}
}
