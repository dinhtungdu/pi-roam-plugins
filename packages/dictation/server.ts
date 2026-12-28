// The sound a page sends, for whoever is signed in, each person's their own, and what is sent from here once it is
// written down. Voice mode is served from `voice/server.ts`, its words written down by the same ears.
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	checkValue,
	constant,
	contribute,
	defineFacet,
	deny,
	forbidden,
	type JsonValue,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import {
	Http,
	type HttpRequest,
	type HttpResponse,
	NodeExecutionEnv,
	ServerRuntime,
} from "@earendil-works/pi-roam/v1/server";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { Hearing } from "./hearing.ts";
import { type By, type Message, Outbox } from "./outbox.ts";
import { dictationPlugin } from "./plugin.ts";
import { Recordings } from "./recordings.ts";
import { type Item, ORDER_MAX, Order, Outgoing, PATH, PIECE_MAX } from "./route.ts";
import { serveVoice } from "./voice/server.ts";

const ID = /^[0-9a-f-]{36}$/;
const NUMBER = /^\d{1,6}$/;
/** Under what a proxy waits for an answer. */
const PATIENCE = 20_000;

const DONE: HttpResponse = { kind: "json", value: {} };
const BAD: HttpResponse = { kind: "error", status: 400 };

const IN = allow({});
const OUT = deny("dictation: only a person's own");

export default defineFacet((host) => {
	const hearing = new Hearing(new NodeExecutionEnv({ cwd: tmpdir() }));
	const root = process.env.DICTATION_FOLDER ?? join(tmpdir(), "pi-dictation");
	/** Whoever shows what is on its way. */
	const shown = new Set<() => void>();
	let outgoing: (person: string) => Item[] = () => [];
	/** `run` for the person who asks; one recording's address is checked, as it names a folder. */
	const forPerson =
		(run: (by: By, request: HttpRequest) => Promise<HttpResponse>) => async (request: HttpRequest, ctx: Ctx) => {
			// Pi Roam's server signs requests in as its principals only.
			const principal = ctx.principal as PiRoamPrincipal | undefined;
			if (principal?.kind !== "person") return { kind: "error", status: 403 } as const;
			const { id } = request.params;
			return id !== undefined && !ID.test(id) ? BAD : run(principal, request);
		};
	serveVoice(host, hearing);
	contribute(host, dictationPlugin.id("sound"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const recordings = new Recordings(root, hearing);
		/** Pi's own Send, by its person: what they may do there is asked now, and so are their model and their names. */
		const submit = ({ person, name }: By, { session, conversation, parts, ...how }: Message) =>
			runtime.value.host.root(
				async (ctx) => {
					const held = await ctx.get(AgentConversation, { session, conversation });
					if (held.submit === undefined) throw forbidden("dictation: they may not write there");
					await held.submit({ parts: [...parts], ...how }, ctx);
				},
				BACKGROUND_CONTEXT,
				{ principal: { kind: "person", person, name } },
			);
		const outbox = new Outbox(root, recordings, submit, () => {
			for (const show of shown) show();
		});
		self.open(
			async () => {
				outgoing = (person) => outbox.list(person);
			},
			() => outbox.close(),
		);
		self.contribute(Http, {
			routes: {
				[`PUT ${PATH}/:id/:part/:n`]: {
					handler: forPerson(async ({ person }, request) => {
						const { id = "", part = "", n = "" } = request.params;
						if (!NUMBER.test(part) || !NUMBER.test(n)) return BAD;
						const place = request.query.get("place") ?? "";
						await recordings.put(person, id, Number(part), Number(n), place, await bodyOf(request, PIECE_MAX));
						outbox.arrived(person, id);
						return DONE;
					}),
				},
				[`POST ${PATH}/:id`]: {
					handler: forPerson(async ({ person }, { params }) => ({
						kind: "json",
						value: await recordings.finish(person, params.id ?? "", PATIENCE),
					})),
				},
				[`POST ${PATH}/:id/send`]: {
					handler: forPerson(async ({ person, name }, request) => {
						const order = parsed(await bodyOf(request, ORDER_MAX));
						if (checkValue(Order, order) !== undefined) return BAD;
						await outbox.take({ person, name }, request.params.id ?? "", order as Order);
						return DONE;
					}),
				},
				[`POST ${PATH}/:id/back`]: {
					handler: forPerson(async ({ person }, { params, query }) => ({
						kind: "json",
						// What a mention names came as JSON.
						value: (await outbox.back(
							person,
							params.id ?? "",
							query.get("by") ?? undefined,
						)) as unknown as JsonValue,
					})),
				},
				[`DELETE ${PATH}/:id`]: {
					handler: forPerson(async ({ person }, { params }) => {
						await outbox.drop(person, params.id ?? "");
						await recordings.drop(person, params.id ?? "");
						return DONE;
					}),
				},
				[`GET ${PATH}/ready`]: {
					handler: forPerson(async () => {
						// Asked at the press: the model loads from there on. What is missing is the answer.
						void hearing.warm(BACKGROUND_CONTEXT).catch(() => {});
						return { kind: "json", value: { missing: await hearing.missing(BACKGROUND_CONTEXT) } };
					}),
				},
				[`GET ${PATH}`]: {
					handler: forPerson(async ({ person }, { query }) => ({
						kind: "json",
						value: await recordings.left(person, query.get("place") ?? ""),
					})),
				},
			},
		});
	});
	host.serve(
		Outgoing,
		(_params, principal, _admitted, self) => {
			// Admitted: a person.
			const { person } = principal as Extract<PiRoamPrincipal, { kind: "person" }>;
			const items = self.writable<Item[]>([]);
			const show = () => items.set(outgoing(person));
			self.open(
				async () => {
					shown.add(show);
					show();
				},
				() => void shown.delete(show),
			);
			return { items: self.derive([items], ([now]) => now) };
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? IN : OUT) },
	);
});

async function bodyOf(request: HttpRequest, max: number): Promise<Buffer> {
	const chunks: Uint8Array[] = [];
	for await (const chunk of request.body(max)) chunks.push(chunk);
	return Buffer.concat(chunks);
}

function parsed(body: Buffer): unknown {
	try {
		return JSON.parse(body.toString());
	} catch {
		return undefined;
	}
}
