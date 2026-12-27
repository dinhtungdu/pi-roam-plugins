// Alfred on the server: the first call makes his session, with his memory and his rights, once for each person.
import {
	allow,
	type Ctx,
	constant,
	contribute,
	defineFacet,
	deny,
	forbidden,
	nullable,
	type PersonId,
	type PiRoamPrincipal,
	sessionOf,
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
import { Awake } from "./awake.ts";
import { AlfredKind, Looking, MayI, MyAlfred, NAME } from "./contract.ts";
import { messages } from "./messages.ts";
import { MEMORY, MEMORY_FIRST } from "./persona.ts";
import { alfredPlugin } from "./plugin.ts";
import { SpeaksTo } from "./speaks-to.ts";
import { type House, Houses, serveHouses } from "./store.ts";

const Seen = alfredPlugin.thingValue(AlfredKind, "looking-now", { version: 1, schema: nullable(Looking), empty: null });

type Server = Ctx<PiRoamPrincipal>;
type Person = Extract<PiRoamPrincipal, { readonly kind: "person" }>;

export default defineFacet((host, self) => {
	serveHouses(host);
	serveRequestTypes(self, [MayI]);
	serveSelections(host, [Awake]);
	thingServer(host, AlfredKind, {
		values: [Seen],
		implement: ({ thing, self }) => {
			const seen = Seen.at(self, thing);
			return { looking: () => seen.value, look: ({ looking }, ctx) => seen.update(() => looking, ctx) };
		},
	});
	contribute(host, alfredPlugin.id("speaks"), (self) => {
		const all = self.liveQuery(self.get(Houses, {}).rows.all, {}, { first: 100 });
		self.contribute(
			SpeaksTo,
			self.derive([all], ([{ rows }]) => rows.map(({ session, person }) => ({ session, person }))),
		);
	});

	/** One call at a time for each person: two pages never make two. */
	const calls = new Map<PersonId, Promise<House>>();
	host.serve(
		MyAlfred,
		(_params, principal, _admitted, self) => {
			const { person, name } = principal as Person;
			const houses = self.get(Houses, {});
			const runtime = self.registry(ServerRuntime);
			const mine = self.liveQuery(houses.rows.of, { person }, { first: 1 });
			const ready = self.derive([mine], ([{ rows }]) => (rows[0]?.ready === true ? rows[0] : null));
			return {
				session: self.derive([ready], ([row]) => row?.session ?? ""),
				thing: self.derive([ready], ([row]) => row?.thing ?? ""),
				call: async (_args, ctx) => {
					const begun =
						calls.get(person) ??
						runtime.value.host
							.root(async (server) => {
								const made = await settle(person, server);
								if (made.ready) return made;
								const as: Person = { kind: "person", person, name };
								// The person gives him his rights, as in Share: they see it there and can take it back.
								await runtime.value.host.root((own) => letIn(made, own), server, { principal: as });
								const house = { ...made, ready: true };
								await (await server.get(Houses, {})).put(house, server);
								return house;
							}, ctx)
							.finally(() => calls.delete(person));
					calls.set(person, begun);
					return { session: (await begun).session };
				},
			};
		},
		{ admit: (_params, principal) => constant(principal.kind === "person" ? IN : OUT) },
	);
});

const IN = allow({});
const OUT = deny("alfred: only a person's own");

/** The person's Alfred with all that is in his session: what is there already stays. */
async function settle(person: PersonId, ctx: Server): Promise<House> {
	const things = await ctx.get(Things, {});
	const houses = await ctx.get(Houses, {});
	const before = (await houses.rows.of.page({ person }, 1, ctx)).items[0];
	const [state] =
		before === undefined
			? []
			: await things.archivedOf({ workspaces: [before.session as unknown as WorkspaceId] }, ctx);
	// One that was deleted for good is made anew; one in the Archive is brought back by the person.
	if (before !== undefined && state !== undefined && before.ready) return before;
	if (person !== (await things.owner({}, ctx)))
		throw forbidden("alfred: the owner's only", { message: messages.message("ownerOnly") });
	const pi = await things.pi({}, ctx);
	if ((await nearestDefaults(pi, ctx)).model === null)
		throw forbidden("alfred: no default model", { message: messages.message("noModel") });
	const by = { kind: "person", person } as const;
	const { workspace } = await makeWorkspace(
		things,
		SessionWorkspace,
		{ workspace: pi, name: NAME, input: { shared: false }, by },
		ctx,
	);
	await makeThing(things, InstructionsKind, { workspace, name: MEMORY, input: { text: MEMORY_FIRST }, by }, ctx);
	const { thing } = await makeThing(things, AlfredKind, { workspace, name: NAME, input: {}, by }, ctx);
	return { person, session: sessionOf(workspace), thing, ready: false };
}

async function letIn({ session }: House, ctx: Server): Promise<void> {
	const pi = (await (await ctx.get(Workspace, { workspace: session as unknown as WorkspaceId })).info.value).parent;
	if (pi === null) return;
	const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");
	if (share === undefined) throw forbidden("alfred: the owner's only", { message: messages.message("ownerOnly") });
	await share.setRole({ party: { kind: "agent", session }, role: "admin" }, ctx);
}
