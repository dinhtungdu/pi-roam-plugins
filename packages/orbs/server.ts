// The orbs on the server: the machine kind, who may ask for one, and what keeps them.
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
import { callerOfPrincipal, givesTo, thingServer } from "@earendil-works/pi-roam/v1/server";
import { machineAvailable, machineGone, machineStatus } from "@earendil-works/pi-roam/v1/server/environments";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { hasAmp, threadPage } from "./amp.ts";
import { OrbKind, SessionOrb, Start, Targets } from "./contract.ts";
import { ARMED_MS, Keeper, serveHooks, serveKeeper } from "./keeper.ts";
import { messages } from "./messages.ts";
import { OrbStore, serveStore } from "./store.ts";
import { tellWorktrees } from "./worktrees.ts";

export default defineFacet((host) => {
	serveStore(host);
	serveKeeper(host);
	serveHooks(host);
	tellWorktrees(host);
	thingServer(host, OrbKind, {
		implement: ({ thing, self }) => ({ status: machineStatus(self, thing) }),
		deleted: (thing, ctx) => machineGone(thing, ctx),
	});
	host.serve(
		SessionOrb,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(OrbStore, {});
			const keeper = self.get(Keeper, {});
			return {
				leave: (_args, ctx) => keeper.leave({ session }, ctx),
				now: self.derive([self.liveQuery(store.orbs.one, { session }, { first: 1 })], ([{ rows }]) => {
					const [row] = rows;
					if (row === undefined) return null;
					return { step: row.step, problem: row.problem, page: row.thread === "" ? "" : threadPage(row.thread) };
				}),
			};
		},
		{
			admit: ({ session }, principal, self) =>
				admitted(self, session, principal, (answers) =>
					// Whoever may choose where the session works.
					Object.values(answers).some(({ kind, ticks }) => kind === AgentKind.name && ticks.includes("configure")),
				),
		},
	);
	host.serve(
		Start,
		({ workspace }, _principal, _admitted, self) => {
			const store = self.get(OrbStore, {});
			const keeper = self.get(Keeper, {});
			self.open(
				async (ctx) => void (await keeper.look({ workspace }, ctx)),
				() => undefined,
			);
			return {
				offered: constant(hasAmp()),
				on: self.derive(
					[self.liveQuery(store.armed.one, { workspace }, { first: 1 })],
					([{ rows }]) => rows[0] !== undefined && Date.now() - rows[0].at < ARMED_MS,
				),
				turn: ({ on }, ctx) =>
					on ? store.arm({ workspace, at: Date.now() }, ctx) : store.disarm({ workspace }, ctx),
			};
		},
		{
			admit: ({ workspace }, principal, self) =>
				admitted(
					self,
					workspace,
					principal,
					(answers) => Object.hasOwn(answers, workspace) && answers[workspace]?.ticks.includes("make") === true,
				),
		},
	);
	host.serve(
		Targets,
		({ machine }, _principal, _admitted, self) => {
			const keeper = self.get(Keeper, {});
			return {
				cookie: ({ fresh }, ctx) => keeper.cookie({ machine, fresh }, ctx),
				starting: (_args, ctx) => keeper.beginning({ machine }, ctx),
				ready: (_args, ctx) => keeper.ready({ machine }, ctx),
			};
		},
		{
			// The session's agent, while it may work there.
			admit: ({ workspace, machine }, principal, self) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "agent") return constant(OUT);
				return self.derive([givesTo(self, workspace, caller)], ([answers]) => {
					const answer = Object.hasOwn(answers, machine) ? answers[machine] : undefined;
					return answer?.kind === OrbKind.name && machineAvailable(caller, answer) ? IN : OUT;
				});
			},
		},
	);
});

type Answers = Readonly<Record<string, { readonly kind: string; readonly ticks: readonly string[] }>>;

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
const OUT = deny("orbs: not yours to use here", messages.message("notYours"));
