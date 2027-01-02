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
	type PersonId,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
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
} from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults, SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { AT_FIRST } from "./abilities.ts";
import { ArchiveHolds } from "./archive-holds.ts";
import { Awake } from "./awake.ts";
import { caresOf, catchUp, handOver, heard, unsent } from "./caring.ts";
import { inOrder, OWN } from "./cast.ts";
import { type Character, memoryOf } from "./character.ts";
import { type Assistant, Cast, HandOff } from "./contract.server.ts";
import { MayI, MyAssistants, Whose } from "./contract.ts";
import { messages } from "./messages.ts";
import { memoryFirst } from "./persona.ts";
import { assistantsPlugin } from "./plugin.ts";
import { read, search } from "./recall.ts";
import { handedOff, sendTo, serveShare } from "./share.ts";
import { SpeaksTo } from "./speaks-to.ts";
import { type HouseRow, Houses, mayOf, serveHouses } from "./store.ts";

type Server = Ctx<PiRoamPrincipal>;
type Person = Extract<PiRoamPrincipal, { readonly kind: "person" }>;

export default defineFacet((host, self) => {
	host.serve(Cast, { compose: (table) => table.map(({ value }) => value) });
	contribute(host, assistantsPlugin.id("own-cast"), (self) => {
		for (const him of OWN) self.contribute(Cast, him);
	});
	serveHouses(host);
	serveShare(host);
	serveRequestTypes(self, [MayI]);
	serveSelections(host, [Awake]);
	host.serve(
		Whose,
		({ session }, _principal, _admitted, self) => {
			const houses = self.get(Houses, {});
			const runtime = self.registry(ServerRuntime);
			const cast = self.registry(Cast);
			const characterOf = (id: string) => castOf(cast.value).find((one) => one.id === id);
			/** The person whose assistant lives here; only an assistant's session has one. */
			const personAt = async (ctx: Server): Promise<Person> => {
				const [house] = (await houses.rows.at.page({ session }, 1, ctx)).items;
				if (house === undefined) throw forbidden("assistants: only an assistant reads other sessions");
				return { kind: "person", person: house.person, name: "" };
			};
			const as =
				(ctx: Server) =>
				<T>(fn: (ctx: Server) => Promise<T>, principal: Person) =>
					runtime.value.host.root(fn, ctx, { principal });
			return {
				now: async (_args, ctx) => {
					const [house] = (await houses.rows.at.page({ session }, 1, ctx)).items;
					if (house === undefined) return { character: "", him: null, may: AT_FIRST, memory: "", cares: [] };
					const him = characterOf(house.character);
					const said = (await houses.says.at.page({ session }, 20, ctx)).items;
					return runtime.value.host.root(async (server) => {
						const [memory] =
							him === undefined ? [] : await memoriesIn(session as unknown as WorkspaceId, him, server);
						return {
							character: house.character,
							him: him ?? null,
							may: mayOf(session, said, him?.may),
							memory: memory?.thing ?? "",
							cares: await caresOf(session, server),
						};
					}, ctx);
				},
				handOver: (given, ctx) => runtime.value.host.root((server) => handOver(session, given, server), ctx),
				unsent: (given, ctx) => runtime.value.host.root((server) => unsent(session, given, server), ctx),
				search: async (args, ctx) => search(as(ctx), await personAt(ctx), session, args),
				read: async (args, ctx) => read(as(ctx), await personAt(ctx), args),
				letGo: async ({ session: other }, ctx) => {
					const [care] = (await houses.cares.one.page({ session: other }, 1, ctx)).items;
					if (care?.by !== session) return false;
					await houses.letGo({ session: other }, ctx);
					return true;
				},
				ended: async (how, ctx) => {
					await runtime.value.host.root((server) => heard(session, how, server), ctx);
					return null;
				},
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(principal.kind === "worker" && principal.session === session ? IN : OUT),
		},
	);
	contribute(host, assistantsPlugin.id("speaks"), (self) => {
		const houses = self.get(Houses, {});
		const all = self.liveQuery(houses.rows.all, {}, { first: 100 });
		// Those who live here already, though nothing here says so yet, are at home before anyone calls them.
		const runtime = self.registry(ServerRuntime);
		const cast = self.registry(Cast);
		self.onLive(async (ctx) => {
			const things = await ctx.get(Things, {});
			const [owner, pi] = [await things.owner({}, ctx), await things.pi({}, ctx)];
			const { items } = await (await ctx.get(Houses, {})).rows.all.page({}, 100, ctx);
			for (const house of items) await tidied(house, ctx);
			for (const him of castOf(cast.value))
				if (!items.some(({ character }) => character === him.id) && (await foundAt(pi, him, ctx)) !== undefined)
					await runtime.value.host.root(
						async (own) => void (await (await own.get(MyAssistants, {})).call({ character: him.id }, own)),
						ctx,
						{ principal: { kind: "person", person: owner, name: "" } },
					);
			await catchUp(ctx);
		});
		self.contribute(SessionRemoved, async (session, ctx) => void (await houses.letGo({ session }, ctx)));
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
			const cast = self.registry(Cast);
			const characterOf = (id: string) => castOf(cast.value).find((one) => one.id === id);
			const says = self.liveQuery(houses.says.all, {}, { first: 500 });
			const cares = self.liveQuery(houses.cares.all, {}, { first: 500 });
			return {
				cast: self.derive([cast], ([all]) => castOf(all)),
				houses: self.derive([mine, says, cares, cast], ([{ rows }, said, cared, all]) =>
					rows
						.filter(({ ready }) => ready)
						.map(({ character, session }) => ({
							character,
							session,
							may: mayOf(session, said.rows, castOf(all).find((one) => one.id === character)?.may),
							cares: cared.rows.filter(({ by }) => by === session).map((care) => care.session),
						})),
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
								await runtime.value.host.root((own) => renamed(made, him, own), server, { principal: as });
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
				allow: async ({ character, ability, say }, ctx) => {
					const house = mine.value.rows.find((one) => one.character === character);
					if (house !== undefined) await houses.allow({ at: house.session, ability, say }, ctx);
					return null;
				},
			};
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? IN : OUT) },
	);
	host.serve(
		HandOff,
		(_params, principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				give: async ({ assistant, text, files }, ctx) => {
					const as = principal as Person;
					return runtime.value.host.root(
						async (own) => {
							const { session } = await (await own.get(MyAssistants, {})).call({ character: assistant }, own);
							await sendTo(
								session as SessionId,
								await handedOff(text, files, own),
								`hand-off:${crypto.randomUUID()}`,
								own,
							);
							return true;
						},
						ctx,
						{ principal: as },
					);
				},
			};
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? IN : OUT) },
	);
});

const castOf = (cast: readonly Assistant[]): Character[] => inOrder(cast as readonly Character[]);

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
	return { person, character: him.id, session: sessionOf(workspace), thing: "", ready: false };
}

/**
 * A plugin may rename its assistant (Coffee's Barista became James): his session takes the new name, and his memory the one
 * memory page there is under another name, or a new one where there is none. What he remembered stays.
 */
async function renamed({ session, person }: HouseRow, him: Character, ctx: Server): Promise<void> {
	const workspace = session as unknown as WorkspaceId;
	const held = await ctx.get(Workspace, { workspace });
	const rename = withTicks(held, "rename");
	if (rename === undefined) return;
	if ((await held.info.value).name !== him.name) await rename.setName({ name: him.name }, ctx);
	const pages = await thingsIn(workspace, InstructionsKind.name, ctx);
	if (pages.some(({ name }) => name === memoryOf(him))) return;
	const old = pages.find(({ name }) => /^What .+ remembers$/.test(name));
	if (old !== undefined) return void (await rename.renameThing({ thing: old.thing, name: memoryOf(him) }, ctx));
	await makeThing(
		await ctx.get(Things, {}),
		InstructionsKind,
		{ workspace, name: memoryOf(him), input: { text: memoryFirst(him) }, by: { kind: "person", person } },
		ctx,
	);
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

/** Takes out the parts of the plugin's that stood in his session (`store.ts`), and the one of the day he was the only one. */
async function tidied(house: HouseRow, ctx: Server): Promise<void> {
	if (house.thing === "") return;
	const things = await ctx.get(Things, {});
	const { rows } = await until(
		(
			await ctx.get(ThingsList, {
				workspace: house.session as unknown as WorkspaceId,
				kind: "" as KindName,
				from: "here",
			})
		).list,
		() => true,
		ctx,
	);
	for (const { thing, kind } of rows)
		if (thing === house.thing || (kind as string) === "tung.alfred.alfred") await things.remove({ thing }, ctx);
	await (await ctx.get(Houses, {})).put({ ...house, thing: "" }, ctx);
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
