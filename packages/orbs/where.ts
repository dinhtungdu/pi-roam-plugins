// Where a session works, and running a program there. Server code: it checks no caller, and `ctx` is the server's own.
// The same file in packages/worktrees, packages/drive, packages/orbs: a plugin's build takes nothing from a folder beside
// it. Change all; `test/where.test.ts` holds them to each other.
import {
	type Context,
	type Ctx,
	idOf,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	ThingsList,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { ExecutionEnv, Things } from "@earendil-works/pi-roam/v1/server";
import { type MachineKeep, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";

export type Agent = Reference<typeof AgentKind.contract>;

/** The session's agent thing. */
export async function agentOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Agent> {
	const listed = await (await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" })).list.watch(
		ctx,
	);
	const row = listed.value.rows[0];
	await listed.stop();
	const thing = row === undefined ? undefined : idOf(AgentKind, row);
	if (thing === undefined) throw new Error(`${session} has no agent`);
	return ctx.get(AgentKind.contract, { workspace: session, thing });
}

/** Where the session's main conversation works; `null`: nowhere. */
export async function locationOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Location | null> {
	const agent = await agentOf(session, ctx);
	const settings = await agent.settings.watch(ctx);
	const own = settings.value.rows.find((row) => row.conversation === agent.main.value)?.location;
	await settings.stop();
	return own === undefined ? agent.location.value : own;
}

/** The machine as `workspace` reaches it; `undefined` where it can't, and for Windows: it has no shell of ours. */
export async function reached(
	{ things, keep }: { readonly things: Reference<typeof Things>; readonly keep: MachineKeep },
	workspace: WorkspaceId,
	machine: MachineId,
	context: Context,
): Promise<ExecutionEnv | undefined> {
	const on = await reachMachine(things, keep, workspace, machine, context);
	return on === undefined || on.platform === "windows" ? undefined : on.env;
}

export type Out = { readonly code: number; readonly out: string; readonly err: string };

/** What a program or its machine could not do, in words a person reads. */
export class ProgramError extends Error {}

/** Runs a program on the machine to its end and answers what it wrote; no shell but one it names. */
export async function run(
	on: ExecutionEnv,
	argv: readonly string[],
	how: {
		readonly cwd: string;
		/** In seconds, as Pi's machines count it. */
		readonly timeout: number;
		readonly env: Readonly<Record<string, string>>;
	},
	context: Context,
): Promise<Out> {
	let out = "";
	let err = "";
	const done = await on.exec(
		argv,
		{
			...how,
			onOutput: (text, _context, { stream }) => {
				if (stream === "stderr") err += text;
				else out += text;
			},
		},
		context,
	);
	if (done.ok) return { code: done.value.exitCode, out, err };
	context.abortSignal?.throwIfAborted();
	throw new ProgramError(done.error.code === "timeout" ? "It took too long." : done.error.message);
}
