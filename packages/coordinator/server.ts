// The coordinator plugin on the server: its store, the coordinated workspace (opening with the app, made with its
// Coordinator and session defaults), the Coordinator (its session made right after it) and the list of what a workspace
// and its threads made.

import {
	type Ctx,
	contribute,
	defineFacet,
	forbidden,
	type PiRoamPrincipal,
	type SessionId,
	uuidv7,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import {
	callerKey,
	callerOf,
	Gives,
	OneThing,
	type Requirement,
	ServerRuntime,
	serveMarks,
	serveRequestTypes,
	serveSelections,
	Things,
	thingServer,
	workspaceServer,
} from "@earendil-works/pi-roam/v1/server";
import {
	checkMachine,
	machineAnswer,
	machineAvailable,
	machineScratch,
	machineTick,
	placedLocation,
} from "@earendil-works/pi-roam/v1/server/environments";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { nearestDefaults, SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import {
	type LocationChoiceOrNull,
	type SessionDefaults,
	SessionDefaultsKind,
} from "@earendil-works/pi-roam/v1/sessions";
import { ArchiveHolds } from "./archive-holds.ts";
import {
	COORDINATOR_SWITCHES,
	CoordinatedWorkspace,
	CoordinatorApp,
	CoordinatorKind,
	CoordinatorToolsKind,
	FIRST_LIMIT,
	GrowRequest,
	Results,
	ScheduledTasks,
	Tab,
	TabThings,
	type ThreadNote,
} from "./contract.ts";
import { grow, serveGrow } from "./grow.ts";
import { messages } from "./messages.ts";
import { keepOwnSession, ownSessionRemoved } from "./own-session.ts";
import { coordinatorPlugin } from "./plugin.ts";
import { deliver, ended, serveReports } from "./reports.ts";
import type { Known } from "./standing.ts";
import { CoordinatorStore, serveStore } from "./store.ts";
import { answers, look, note, read, resolve, start, stop, tell } from "./threads.ts";
import { Turns } from "./turns.ts";

/** Which of the agents' tools are switched off, per thing. */
const CoordinatorSwitches = coordinatorPlugin.thingValue(
	CoordinatorToolsKind,
	"switches",
	switchesValue(COORDINATOR_SWITCHES),
);

/** A new empty folder on `machine` for a coordinated workspace's threads together; none where the machine isn't there. */
async function ownFolder(
	parent: WorkspaceId,
	machine: MachineId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<LocationChoiceOrNull> {
	const folder = await machineScratch(parent, machine, `coordinator-${uuidv7()}`, ctx);
	return folder === null ? null : { kind: "folder", location: { machine, folder } };
}

/** The most threads a list shows notes on: its live ones, the newest. */
const NOTES_MAX = 5_000;

export default defineFacet((host, self) => {
	const turns = new Turns();
	serveStore(host);
	serveSelections(host, [Results, TabThings, ScheduledTasks]);
	serveMarks(host, [Tab]);
	self.contribute(SessionRemoved, ownSessionRemoved(turns));
	// The coordinator's own conversation goes with its workspace, never by itself.
	contribute(host, coordinatorPlugin.id("stays"), (own) => {
		own.contribute(ArchiveHolds, {
			holds: async (session, ctx) =>
				(await (await ctx.get(CoordinatorStore, {})).coordinators.ofSession.page({ session }, 1, ctx)).items
					.length > 0,
		});
	});
	serveReports(host, turns);
	serveGrow(host);
	serveRequestTypes(self, [GrowRequest]);
	serveToolSwitches(host, CoordinatorToolsKind, COORDINATOR_SWITCHES, CoordinatorSwitches);

	workspaceServer(host, CoordinatedWorkspace, {
		making: async ({ parent, input, by }, ctx) => {
			const things = await ctx.get(Things, {});
			const above = await nearestDefaults(parent, ctx);
			const caller = callerOf(by);
			const requires: Requirement[] = [];
			const answerOn = (machine: MachineId) => machineAnswer(things, parent, machine, caller, ctx);
			const needs = (machine: MachineId) => {
				const tick = machineTick(caller);
				if (tick !== undefined) requires.push({ kind: "answer", workspace: parent, thing: machine, caller, tick });
			};
			// Right below Pi a folder of its own, whatever new sessions start in there: the work may be of any kind. In a
			// place with a folder, that one.
			const inPi = parent === (await things.pi({}, ctx));
			let location: LocationChoiceOrNull = above.location;
			if (input.location !== undefined) {
				const chosen = input.location;
				const machine: MachineId = chosen.kind === "folder" ? chosen.location.machine : chosen.machine;
				// A person or agent must pass the machine rule there, now and at the commit.
				if (caller.kind !== "server") checkMachine(machine, caller, await answerOn(machine));
				needs(machine);
				location =
					chosen.kind === "scratch"
						? await ownFolder(parent, machine, ctx)
						: { kind: "folder", location: await placedLocation(parent, chosen.location, ctx) };
			} else if (location === null || location.kind === "scratch" || inPi) {
				// The one thing of This device's kind (`""`: none now), so a machine.
				const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId | "";
				const machine =
					location === null ? device : location.kind === "folder" ? location.location.machine : location.machine;
				if (machine !== "" && machineAvailable(caller, await answerOn(machine))) {
					needs(machine);
					location = await ownFolder(parent, machine, ctx);
				}
			}
			if (location === null && (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value === "")
				throw forbidden("coordinator: no machine to work on", { message: messages.message("noMachine") });
			// Shared: everyone in the workspace sees its sessions; one person's own can still be made Private.
			const defaults: SessionDefaults = { model: above.model, location, shared: true, opensWith: above.opensWith };
			return {
				private: input.private ?? false,
				opensWith: { kind: "app", app: CoordinatorApp },
				requires,
				things: [
					{ kind: SessionDefaultsKind, name: "Session defaults", input: { defaults }, fixed: true },
					{
						kind: CoordinatorKind,
						name: "Coordinator",
						input: { goal: input.goal ?? "", ...(input.from === undefined ? {} : { from: input.from }) },
						fixed: true,
					},
				],
			};
		},
	});

	thingServer(host, CoordinatorKind, {
		implement: ({ thing: coordinator, workspace, caller, self }) => {
			const store = self.get(CoordinatorStore, {});
			const runtime = self.registry(ServerRuntime);
			const known: Known = { store, coordinator, turns };
			const host = () => runtime.value.host;
			const acting = { ...known, host, caller };
			const readRow = () => {
				const row = self.liveQuery(store.coordinators.one, { coordinator }, { first: 1 });
				if (caller.kind !== "person") return self.derive([row], ([{ rows }]) => rows[0] ?? null);
				// A guest of one thread holds the Coordinator through that: `null` for them. `above`: where else they are.
				const key = callerKey({ kind: "person", person: caller.person, name: "" });
				const { answers } = self.get(Gives, { workspace, callerKey: key });
				return self.derive([row, answers], ([{ rows }, given]) => {
					const own = rows[0];
					if (own === undefined) return null;
					return own.place === workspace || given[workspace]?.above?.includes(own.place) === true ? own : null;
				});
			};
			let row: ReturnType<typeof readRow> | undefined;
			/** The row, read once for the members below. */
			const theRow = () => {
				row ??= readRow();
				return row;
			};
			return {
				goal: () => self.derive([theRow()], ([own]) => own?.goal ?? null),
				// Cast: `""` until made, else the id the store was given.
				session: () => self.derive([theRow()], ([own]) => (own?.session || null) as SessionId | null),
				limit: () => self.derive([theRow()], ([own]) => own?.limit ?? null),
				threads: () => {
					// The caller's own children list: nobody reads a note on a session they don't see (one made Private).
					const seen = self.derive([self.get(Workspace, { workspace }).children], ([{ rows }]) =>
						// One text, so a turn in a thread, which changes its row, changes nothing here.
						rows
							.flatMap((row) => (row.presence.kind === "present" ? [row.workspace] : []))
							.join(" "),
					);
					const list = self.list("threads", [[store.threads.here, { coordinator }]], { first: NOTES_MAX });
					return self.derive([list.value, seen], ([{ rows, moreAfter }, sessions]) => {
						const visible = new Set(sessions.split(" "));
						return {
							rows: rows
								.filter(({ session }) => visible.has(session))
								.map(
									({ session, line, resolved, asking, plan, pictures }): ThreadNote => ({
										session,
										line,
										resolved,
										asking,
										...(plan.steps.length === 0 ? {} : { plan }),
										...(pictures.length === 0 ? {} : { pictures }),
									}),
								),
							moreAfter,
						};
					});
				},
				setGoal: ({ goal }, ctx) => store.set({ coordinator, goal }, ctx),
				setLimit: async ({ limit }, ctx) => {
					await store.set({ coordinator, limit }, ctx);
					// There may be room now for what was refused.
					await host().root((root) => deliver(known, root), ctx);
					return null;
				},
				setResolved: (args, ctx) => resolve(acting, args, ctx),
				start: (args, ctx) => start(acting, args, ctx),
				tell: (args, ctx) => tell(acting, args, ctx),
				stop: ({ thread }, ctx) => stop(acting, thread, ctx),
				look: (_args, ctx) => look(acting, ctx),
				answers: (args, ctx) => answers(acting, args, ctx),
				messages: ({ thread, ...from }, ctx) =>
					read(acting, thread, (messages, root) => messages.since(from, root), ctx),
				message: ({ thread, ...from }, ctx) =>
					read(acting, thread, (messages, root) => messages.text(from, root), ctx),
				note: (args, ctx) => note(acting, args, ctx),
				ended: async (run) => (caller.kind === "agent" ? ended(host(), known, caller.session, run) : null),
			};
		},
		making: async ({ thing: coordinator, workspace, input }, ctx) => {
			await (await ctx.get(CoordinatorStore, {})).put(
				{ coordinator, place: workspace, goal: input.goal ?? "", limit: FIRST_LIMIT },
				ctx,
			);
		},
		/** Its session, made once: safe to repeat after a stop between the make and its record. */
		made: async ({ thing: coordinator, workspace, input, by }, ctx) => {
			const known = { store: await ctx.get(CoordinatorStore, {}), coordinator, turns };
			await keepOwnSession(known, ctx);
			if (input.from !== undefined) await grow(known, { place: workspace, from: input.from, by }, ctx);
		},
		deleted: async (coordinator, ctx) => {
			await (await ctx.get(CoordinatorStore, {})).clear({ coordinator }, ctx);
		},
	});
});
