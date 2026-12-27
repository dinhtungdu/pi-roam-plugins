// The assistants on the server: the first call of one makes his session, with his memory and his rights, once for each person.
import {
	allow,
	type Ctx,
	constant,
	contribute,
	defineFacet,
	deny,
	forbidden,
	type KindName,
	nullable,
	type PersonId,
	type PiRoamPrincipal,
	sessionOf,
	str,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import {
	makeThing,
	makeWorkspace,
	ServerRuntime,
	serveRequestTypes,
	serveSelections,
	Things,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ArchiveHolds } from "./archive-holds.ts";
import { Awake } from "./awake.ts";
import { CAST, characterOf } from "./cast.ts";
import { type Character, memoryOf } from "./character.ts";
import { AssistantKind, Looking, MayI, MyAssistants } from "./contract.ts";
import { messages } from "./messages.ts";
import { memoryFirst } from "./persona.ts";
import { assistantsPlugin } from "./plugin.ts";
import { SpeaksTo } from "./speaks-to.ts";
import { type HouseRow, Houses, serveHouses } from "./store.ts";

const Seen = assistantsPlugin.thingValue(AssistantKind, "looking-now", {
	version: 1,
	schema: nullable(Looking),
	empty: null,
});

/** Whose it is; never changed. */
const Whose = assistantsPlugin.thingValue(AssistantKind, "whose", { version: 1, schema: str(), empty: "" });

type Server = Ctx<PiRoamPrincipal>;
type Person = Extract<PiRoamPrincipal, { readonly kind: "person" }>;

export default defineFacet((host, self) => {
	serveHouses(host);
	serveRequestTypes(self, [MayI]);
	serveSelections(host, [Awake]);
	thingServer(host, AssistantKind, {
		values: [Seen, Whose],
		implement: ({ thing, self }) => {
			const seen = Seen.at(self, thing);
			const whose = Whose.at(self, thing);
			return {
				character: () => whose.value,
				looking: () => seen.value,
				look: ({ looking }, ctx) => seen.update(() => looking, ctx),
			};
		},
		making: async ({ thing, input }, ctx) => {
			await Whose.start(thing, input.character, ctx);
		},
	});
	contribute(host, assistantsPlugin.id("speaks"), (self) => {
		const all = self.liveQuery(self.get(Houses, {}).rows.all, {}, { first: 100 });
		// Those who live here already, though nothing here says so yet, are at home before anyone calls them.
		const runtime = self.registry(ServerRuntime);
		self.onLive(async (ctx) => {
			const things = await ctx.get(Things, {});
			const [owner, pi] = [await things.owner({}, ctx), await things.pi({}, ctx)];
			const { items } = await (await ctx.get(Houses, {})).rows.all.page({}, 100, ctx);
			for (const him of CAST)
				if (!items.some(({ character }) => character === him.id) && (await foundAt(pi, him, ctx)) !== undefined)
					await runtime.value.host.root(
						async (own) => void (await (await own.get(MyAssistants, {})).call({ character: him.id }, own)),
						ctx,
						{ principal: { kind: "person", person: owner, name: "" } },
					);
		});
		self.contribute(ArchiveHolds, {
			holds: async (session) => all.value.rows.some((house) => house.session === session),
		});
		self.contribute(
			SpeaksTo,
			self.derive([all], ([{ rows }]) => rows.map(({ session, person }) => ({ session, person }))),
		);
	});

	/** One call at a time for each: two pages never make two. */
	const calls = new Map<string, Promise<HouseRow>>();
	host.serve(
		MyAssistants,
		(_params, principal, _admitted, self) => {
			const { person, name } = principal as Person;
			const houses = self.get(Houses, {});
			const runtime = self.registry(ServerRuntime);
			const mine = self.liveQuery(houses.rows.of, { person }, { first: 100 });
			return {
				houses: self.derive([mine], ([{ rows }]) =>
					rows
						.filter(({ ready }) => ready)
						.map(({ character, session, thing }) => ({ character, session, thing })),
				),
				call: async ({ character }, ctx) => {
					const him = characterOf(character);
					if (him === undefined) throw forbidden(`assistants: there is no ${character}`);
					const key = `${person} ${character}`;
					const begun =
						calls.get(key) ??
						runtime.value.host
							.root(async (server) => {
								const made = await settle(person, him, server);
								const as: Person = { kind: "person", person, name };
								await runtime.value.host.root((own) => broughtBack(made, own), server, { principal: as });
								if (made.ready) return made;
								// The person gives him his rights, as in Share: they see it there and can take it back.
								await runtime.value.host.root((own) => letIn(made, own), server, { principal: as });
								const house = { ...made, ready: true };
								await (await server.get(Houses, {})).put(house, server);
								return house;
							}, ctx)
							.finally(() => calls.delete(key));
					calls.set(key, begun);
					return { session: (await begun).session };
				},
			};
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? IN : OUT) },
	);
});

const IN = allow({});
const OUT = deny("assistants: only a person's own");

/** The person's `him` with all that is in his session: what is there already stays. */
async function settle(person: PersonId, him: Character, ctx: Server): Promise<HouseRow> {
	const things = await ctx.get(Things, {});
	const houses = await ctx.get(Houses, {});
	const before = (await houses.rows.of.page({ person }, 100, ctx)).items.find(({ character }) => character === him.id);
	const [state] =
		before === undefined
			? []
			: await things.archivedOf({ workspaces: [before.session as unknown as WorkspaceId] }, ctx);
	// One that was deleted for good is made anew; one in the Archive comes back (`broughtBack`).
	if (before !== undefined && state !== undefined && before.ready) return before;
	if (person !== (await things.owner({}, ctx)))
		throw forbidden("assistants: the owner's only", { message: messages.message("ownerOnly") });
	const pi = await things.pi({}, ctx);
	if ((await nearestDefaults(pi, ctx)).model === null)
		throw forbidden("assistants: no default model", { message: messages.message("noModel") });
	const by = { kind: "person", person } as const;
	const workspace: WorkspaceId =
		(await foundAt(pi, him, ctx)) ??
		(await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: pi, name: him.name, input: { shared: false }, by },
			ctx,
		).then((made) => made.workspace));
	if ((await memoriesIn(workspace, him, ctx)).length === 0)
		await makeThing(
			things,
			InstructionsKind,
			{ workspace, name: memoryOf(him), input: { text: memoryFirst(him) }, by },
			ctx,
		);
	const input = { character: him.id };
	const { thing } = await makeThing(things, AssistantKind, { workspace, name: him.name, input, by }, ctx);
	return { person, character: him.id, session: sessionOf(workspace), thing, ready: false };
}

/** The things of `kind` that live in `workspace`. */
async function thingsIn(workspace: WorkspaceId, kind: KindName, ctx: Server) {
	return (await until((await ctx.get(ThingsList, { workspace, kind, from: "here" })).list, () => true, ctx)).rows;
}

const memoriesIn = async (workspace: WorkspaceId, him: Character, ctx: Server) =>
	(await thingsIn(workspace, InstructionsKind.name, ctx)).filter(({ name }) => name === memoryOf(him));

/** A session that is his already, by his name and his memory in it, though nothing here says so: he moves back in, memory and all. */
async function foundAt(pi: WorkspaceId, him: Character, ctx: Server): Promise<WorkspaceId | undefined> {
	const { rows } = await until((await ctx.get(Workspace, { workspace: pi })).children, () => true, ctx);
	for (const { workspace, kind, name } of rows)
		if (kind === SessionWorkspace.name && name === him.name && (await memoriesIn(workspace, him, ctx)).length > 0)
			return workspace;
	return undefined;
}

/** Where Pi's own ways put him in the Archive all the same, calling him brings him back. */
async function broughtBack({ session }: HouseRow, ctx: Server): Promise<void> {
	const things = await ctx.get(Things, {});
	const workspace = session as unknown as WorkspaceId;
	const [state] = await things.archivedOf({ workspaces: [workspace] }, ctx);
	if (state?.archived !== true) return;
	const above = withTicks(await ctx.get(Workspace, { workspace: await things.pi({}, ctx) }), "move");
	await above?.archiveWorkspace({ workspace, archived: false }, ctx);
}

async function letIn({ session }: HouseRow, ctx: Server): Promise<void> {
	const pi = (await (await ctx.get(Workspace, { workspace: session as unknown as WorkspaceId })).info.value).parent;
	if (pi === null) return;
	const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");
	if (share === undefined) throw forbidden("assistants: the owner's only", { message: messages.message("ownerOnly") });
	await share.setRole({ party: { kind: "agent", session }, role: "admin" }, ctx);
}
