// The worktrees on the server: who may do what with a session's, and what keeps them.
import {
	type Admission,
	type AdmitSelf,
	allow,
	constant,
	defineFacet,
	deny,
	type PiRoamPrincipal,
	type Watchable,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { AgentWorktree, Shipped, Start, Worktree } from "./contract.ts";
import { Keeper, serveHooks, serveKeeper, serveWorktrees, toTheEnd } from "./keeper.ts";
import { tellReplies } from "./replies.ts";
import { serveSettings } from "./settings.server.ts";
import { serveStore, TreeStore } from "./store.ts";

export default defineFacet((host) => {
	serveStore(host);
	serveSettings(host);
	serveKeeper(host);
	serveHooks(host);
	serveWorktrees(host);
	tellReplies(host);
	host.serve(
		Worktree,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(TreeStore, {});
			const keeper = self.get(Keeper, {});
			const runtime = self.registry(ServerRuntime);
			return {
				now: self.derive([self.liveQuery(store.trees.one, { session }, { first: 1 })], ([{ rows }]) => {
					const [tree] = rows;
					if (tree === undefined) return null;
					const { name, branch, base, problem } = tree;
					return { name, branch, base, problem };
				}),
				look: (_args, ctx) => keeper.look({ session }, ctx),
				ending: (_args, ctx) => keeper.ending({ session }, ctx),
				begin: () => toTheEnd(runtime.value, (held, ctx) => held.begin({ session }, ctx)),
				update: () => toTheEnd(runtime.value, (held, ctx) => held.update({ session }, ctx)),
				land: () => toTheEnd(runtime.value, (held, ctx) => held.land({ session }, ctx)),
				pull: (_args, ctx) => keeper.pull({ session }, ctx),
				publish: () => toTheEnd(runtime.value, (held, ctx) => held.publish({ session }, ctx)),
				merge: ({ number, head }) =>
					toTheEnd(runtime.value, (held, ctx) => held.merge({ session, number, head }, ctx)),
				heard: ({ comments }, ctx) => store.hear({ session, comments }, ctx),
				leave: () => toTheEnd(runtime.value, (held, ctx) => held.leave({ session }, ctx)),
			};
		},
		{
			// Whoever may choose where the session works.
			admit: ({ session }, principal, self) =>
				admitted(self, session, principal, (answers) =>
					Object.values(answers).some(({ kind, ticks }) => kind === AgentKind.name && ticks.includes("configure")),
				),
		},
	);
	host.serve(
		AgentWorktree,
		({ session }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				begin: ({ take }) => toTheEnd(runtime.value, (held, ctx) => held.enter({ session, take }, ctx)),
				update: () => toTheEnd(runtime.value, (held, ctx) => held.update({ session, agent: true }, ctx)),
				ended: () =>
					toTheEnd(runtime.value, async (held, ctx) => {
						await held.ending({ session }, ctx);
						return null;
					}),
				land: () =>
					toTheEnd(runtime.value, async (held, ctx) =>
						(await held.look({ session }, ctx)).pulls
							? { kind: "published" as const, ...(await held.publish({ session, agent: true }, ctx)) }
							: held.land({ session, agent: true }, ctx),
					),
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(principal.kind === "worker" && principal.session === session ? IN : OUT),
		},
	);
	host.serve(
		Shipped,
		({ workspace }, _principal, _admitted, self) => {
			const store = self.get(TreeStore, {});
			const things = self.get(Things, {});
			const all = self.liveQuery(store.endings.shipped, {}, { first: SHIPPED_MAX });
			const isPi = self.writable(false);
			self.open(
				async (ctx) => isPi.set((await things.pi({}, ctx)) === workspace),
				() => undefined,
			);
			return {
				shipped: self.derive([all, isPi], ([{ rows }, pi]) =>
					pi ? rows.map(({ session, base, at, number }) => ({ session, base, at, number })) : [],
				),
			};
		},
		{ admit: ({ workspace }, principal, self) => admitted(self, workspace, principal, starts(workspace)) },
	);
	host.serve(
		Start,
		({ workspace }, _principal, _admitted, self) => {
			const keeper = self.get(Keeper, {});
			return { look: (_args, ctx) => keeper.place({ workspace }, ctx) };
		},
		{
			// Whoever may start a session there.
			admit: ({ workspace }, principal, self) => admitted(self, workspace, principal, starts(workspace)),
		},
	);
});

type Answers = Readonly<Record<string, { readonly kind: string; readonly ticks: readonly string[] }>>;

/** As many of them as a page is told of. */
const SHIPPED_MAX = 1_000;

const starts = (workspace: WorkspaceId) => (answers: Answers) =>
	Object.hasOwn(answers, workspace) && answers[workspace]?.ticks.includes("make") === true;

/** Lets a person in whom `may` says so of, by what they are given at `workspace`. */
function admitted(
	self: AdmitSelf,
	workspace: WorkspaceId,
	principal: PiRoamPrincipal,
	may: (answers: Answers) => boolean,
): Watchable<Admission<Record<string, never>>> {
	return self.derive([givesTo(self, workspace, callerOfPrincipal(principal))], ([answers]) =>
		principal.kind === "person" && may(answers) ? IN : OUT,
	);
}
const IN = allow({});
const OUT = deny("worktrees: not yours to choose here");
