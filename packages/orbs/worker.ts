// The agent's tools in its session's orb: this worker's own connections there, one per orb, over its portal.
import {
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	contribute,
	defineFacet,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	Connection,
	type ConnectionFetch,
	connectionFetch,
	defineExtension,
	hook,
	NodeExecutionEnv,
	openProcess,
	RemoteExecutionEnv,
	remoteUploadsDir,
	section,
	ToolTask,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { MachineEnvs } from "@earendil-works/pi-roam/v1/worker/environments";
import { HarnessPlugins, thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type OrbId, OrbKind, Targets } from "./contract.ts";
import { openLink } from "./link.ts";
import { orbsPlugin } from "./plugin.ts";
import { type Starting, startingEnvOf } from "./starting-env.ts";

type Kept = {
	readonly connection: Connection;
	readonly http: ConnectionFetch;
	/** `undefined`: it was up when this worker first asked. */
	readonly starting: Promise<Starting | undefined>;
};

const StartingEnv = startingEnvOf({ RemoteExecutionEnv, NodeExecutionEnv });

const told = (folder: string) =>
	`This session has a throwaway machine of its own, an Amp Orb. ${!/\/workspace\/[^/]+$/.test(folder) ? "It belongs to no project: its folder there is an empty one to work in." : "The project is cloned there on a new branch of its own (pi/orb-…), so it needs no worktree or other copy."} What isn't pushed is lost with the orb: when work is finished, push the branch, or do with it what the person or the project's instructions say. The person's own amp and gh sign-ins are in there: use them only for what was asked.`;

type Ask = <T>(does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context) => Promise<T>;

class Links {
	readonly #ask: Ask;
	readonly #kept = new Map<OrbId, Kept>();
	#closed = false;

	constructor(ask: Ask) {
		this.#ask = ask;
	}

	/** The orb's connection. Its first request waits until the orb is up; the server lets the agent in while it may work there. */
	at(machine: OrbId, workspace: WorkspaceId): Kept {
		if (this.#closed) throw new Error("orbs: this worker's connections closed");
		const kept = this.#kept.get(machine);
		if (kept !== undefined) return kept;
		const cookies = { now: undefined as Promise<string> | undefined };
		const cookie = (fresh: boolean): Promise<string> => {
			if (cookies.now !== undefined && !fresh) return cookies.now;
			const next = this.#ask(
				async (ctx) => (await (await ctx.get(Targets, { workspace, machine })).cookie({ fresh }, ctx)).cookie,
				BACKGROUND_CONTEXT,
			);
			cookies.now = next;
			next.catch(() => {
				cookies.now = undefined;
			});
			return next;
		};
		const ready = () =>
			this.#ask(async (ctx) => (await ctx.get(Targets, { workspace, machine })).ready({}, ctx), BACKGROUND_CONTEXT);
		const starting = this.#ask(
			async (ctx) => (await ctx.get(Targets, { workspace, machine })).starting({}, ctx),
			BACKGROUND_CONTEXT,
		).then((now): Starting | undefined => {
			if (now === null) return undefined;
			const start: Starting = { ...now, over: false, up: ready() };
			const over = () => {
				start.over = true;
			};
			start.up.then(over, over);
			return start;
		});
		starting.catch(() => {});
		const connection = new Connection({
			transport: async (token, events, signal) => {
				const { url, sha } = await ready();
				return openLink({ url, cookie }, sha, token, events, signal);
			},
		});
		const next = { connection, http: connectionFetch(connection), starting };
		this.#kept.set(machine, next);
		return next;
	}

	/** Waits until every orb the session works in is up: rejects with why one isn't. */
	async up(): Promise<void> {
		for (const { starting } of this.#kept.values()) await (await starting)?.up;
	}

	close(): void {
		this.#closed = true;
		for (const kept of this.#kept.values()) shut(kept);
		this.#kept.clear();
	}
}

function shut({ connection, http }: Kept): void {
	http.close();
	void connection.close();
}

export default defineFacet((host, self) => {
	thingHarness(self, OrbKind);
	contribute(host, orbsPlugin.id("envs"), (part) => {
		const runtime = part.registry(WorkerRuntime);
		const links = part.open(
			async () => new Links((does, context) => runtime.value.host.root(does, context)),
			(open) => open.close(),
		);
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: orbsPlugin.id("hold"),
				sections: [
					section("orb", ({ env }) => (env?.id.startsWith("tung.orbs:") === true ? told(env.cwd) : undefined)),
				],
				hooks: [
					hook(ToolTask, {
						// The agent may think while its orb starts; what it does waits. A failed start is the call's answer.
						beforeTool: async () => {
							await links.value.up();
							return undefined;
						},
					}),
				],
			}),
		]);
		part.contribute(MachineEnvs, [
			{
				// Pi asks a kind's entry only for machines of its kind.
				kind: OrbKind.name,
				env: async (machine, workspace, { folder }) => {
					const { connection, starting } = links.value.at(machine as OrbId, workspace);
					const options = { connection, id: `tung.orbs:${machine}`, cwd: folder };
					const start = await starting;
					if (start === undefined || start.over) return new RemoteExecutionEnv(options);
					return new StartingEnv(options, start);
				},
				process: async (machine, workspace, { folder }, options) => {
					const { connection } = links.value.at(machine as OrbId, workspace);
					return openProcess(connection, { ...options, cwd: folder });
				},
				fetch: async (machine, workspace, input, init) =>
					links.value.at(machine as OrbId, workspace).http.fetch(input, init),
				uploads: async (machine, workspace, context) => {
					const { connection } = links.value.at(machine as OrbId, workspace);
					return remoteUploadsDir(await connection.info(context.abortSignal));
				},
			},
		]);
	});
});
