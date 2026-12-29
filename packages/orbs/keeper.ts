// What starts a session's orb before its agent's first step, reaches it, and puts it away with its session. Server code of
// this plugin only: it checks no caller, and acts as the server.
import {
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	type Ctx,
	callerKeyOf,
	contribute,
	type FacetHost,
	type FolderPath,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	reportError,
	type SessionId,
	SessionId as SessionIdSchema,
	str,
	Workspace,
	type WorkspaceId,
	WorkspaceId as WorkspaceIdSchema,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import {
	Connection,
	connectionFetch,
	type ExecutionEnv,
	makeThing,
	NodeExecutionEnv,
	piEnvDaemons,
	RemoteExecutionEnv,
	remoteUploadsDir,
	ServerRuntime,
	Things,
	type WorkerRunner,
	WorkerRunnerWraps,
} from "@earendil-works/pi-roam/v1/server";
import {
	keptTerminals,
	type MachineConnection,
	MachineConnections,
	MachineHosts,
} from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults, SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { archiveOrb, portalOf, signIn, startOrb } from "./amp.ts";
import { FIRST_SIZE, OrbId, OrbKind, SETUP, type Size } from "./contract.ts";
import { openLink, type Portal, PortalError } from "./link.ts";
import { readyOrb } from "./orb.ts";
import { orbsPlugin } from "./plugin.ts";
import { freshEnvOf, type Starting, startingEnvOf } from "./starting-env.ts";
import { type OrbRow, OrbStore } from "./store.ts";
import { agentOf, locationOf, reached, run } from "./where.ts";

/** A size chosen for a session nobody then began is forgotten. */
export const NEXT_MS = 60 * 60_000;
const START_MS = 5 * 60_000;
/** Amp refuses more than about ten reads of a thread a minute. */
const READ_MS = 8000;
/** How long a project's setup script may take, in seconds: a waiting command is given up after 15 minutes (`tung.limits`). */
const SETUP_S = 10 * 60;
const TIDY_MS = 10 * 60_000;

const ofOrb = obj({ machine: OrbId });

export const Keeper = orbsPlugin.local("keeper", {
	version: 1,
	params: {},
	members: {
		/** Before a session's worker starts: one begun on Amp Orb moves to its own, a restored one's is taken out again. Never refuses. */
		starting: method(obj({ session: SessionIdSchema })),
		gone: method(obj({ session: SessionIdSchema })),
		/**
		 * The folder new sessions of the place work in on this Mac, or did before an orb was made their default; `project`:
		 * whether the place is one (not Global, whose sessions get a scratch folder); `orb`: whether its default is an orb.
		 */
		folder: method(
			obj({ workspace: WorkspaceIdSchema }),
			obj({ project: bool(), orb: bool(), at: nullable(obj({ machine: str(), folder: str() })) }),
		),
		/** Back to where the session would have worked without an orb. */
		leave: method(obj({ session: SessionIdSchema })),
		/** Puts the orbs of archived sessions away. */
		tidy: method(obj({})),
		beginning: method(ofOrb, nullable(obj({ folder: str(), home: str(), from: str() }))),
		cookie: method(obj({ machine: OrbId, fresh: bool() }), obj({ cookie: str() })),
		ready: method(ofOrb, obj({ url: str(), sha: str() })),
	},
});

/** The home of the one account Amp's orbs have. */
const HOME = process.env.TUNG_ORBS_HOME ?? "/home/user";
/** Where Amp itself works in an orb: a project is in its `repo`, a session of no project in this one. */
const SCRATCH = `${HOME}/workspace`;
/** What a ready orb's `problem` says when the project has no address to clone from. */
export const NO_ORIGIN = "none";

const StartingEnv = startingEnvOf({ RemoteExecutionEnv, NodeExecutionEnv });
const FreshEnv = freshEnvOf({ RemoteExecutionEnv, NodeExecutionEnv });
/** Why nothing runs on the machine that stands for a fresh orb. */
const ONLY_NEW = "Start a new session to use an Orb";

/** A folder on a machine. */
type Place = { readonly machine: MachineId; readonly folder: string } | undefined;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function serveKeeper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Keeper, (_params, self) => {
		const store = self.get(OrbStore, {});
		const things = self.get(Things, {});
		const keep = self.registry(MachineConnections);
		const runtime = self.registry(ServerRuntime);
		const asServer = <T>(does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context) =>
			runtime.value.host.root(does, context);

		const rowOf = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) =>
			(await store.orbs.one.page({ session }, 1, ctx)).items[0];
		const ofThing = async (thing: string, ctx: Ctx<PiRoamPrincipal>) => {
			const row = (await store.orbs.of.page({ thing }, 1, ctx)).items[0];
			if (row === undefined) throw new PortalError(ONLY_NEW);
			return row;
		};
		/** Whether the machine is the one that stands for a fresh orb. */
		const isFresh = async (session: SessionId, machine: MachineId, ctx: Ctx<PiRoamPrincipal>) => {
			const callerKey = callerKeyOf({ kind: "server" });
			const answer = await things.answerOf({ workspace: session, thing: machine, callerKey }, ctx);
			if (answer?.kind !== OrbKind.name) return false;
			return (await store.orbs.of.page({ thing: machine }, 1, ctx)).items.length === 0;
		};

		/** The folder on this Mac the orb's copy is made from; `""`: it isn't on this Mac, or not in a repository. */
		const sourceOf = async ({ session, from, backMachine, backFolder }: OrbRow, ctx: Ctx<PiRoamPrincipal>) => {
			if (from === "" || backMachine === "") return "";
			const callerKey = callerKeyOf({ kind: "server" });
			const thing = backMachine as string as MachineId;
			const back = await things.answerOf({ workspace: session, thing, callerKey }, ctx);
			return back?.kind === ThisDevice.name ? backFolder : "";
		};

		const cookies = new Map<string, Promise<string>>();
		/** One sign-in for everyone who asks; a new one a few seconds after the last serves all who were refused. */
		const signedIn = new Map<string, number>();
		const cookieOf = (url: string, fresh: boolean): Promise<string> => {
			const kept = cookies.get(url);
			if (kept !== undefined && !(fresh && Date.now() - (signedIn.get(url) ?? 0) > 5000)) return kept;
			const next = signIn(url);
			cookies.set(url, next);
			signedIn.set(url, Date.now());
			next.catch(() => cookies.get(url) === next && cookies.delete(url));
			return next;
		};
		const portalAt = (url: string): Portal => ({ url, cookie: (fresh) => cookieOf(url, fresh) });

		const made = new Map<string, Promise<string>>();
		/** The orb made ready once in this server's life: what it was sent stays there. */
		const shaOf = (url: string): Promise<string> => {
			const kept = made.get(url);
			if (kept !== undefined) return kept;
			const next = readyOrb(portalAt(url), (system) => piEnvDaemons().for(system as never)).then(({ sha }) => sha);
			made.set(url, next);
			next.catch(() => made.delete(url));
			return next;
		};

		const fresh = (machine: string): MachineConnection => {
			const connection = new Connection({ transport: () => Promise.reject(new PortalError(ONLY_NEW)) });
			const never: Starting = { over: false, up: Promise.resolve(), folder: SCRATCH, home: HOME, from: "" };
			return {
				host: {
					env: new FreshEnv({ connection, id: filesOf(machine), cwd: "/" }, never),
					hidden: [],
					platform: "posix",
					home: HOME as FolderPath,
					uploads: remoteUploadsDir({ os: "linux", home: HOME }),
					fetch: () => Promise.reject(new PortalError(ONLY_NEW)),
				},
				close: () => void connection.close(),
			};
		};
		/** Everything there waits in the connection until the orb is up; only where its project is, is known before. */
		const connect = async (machine: string, context: Context): Promise<MachineConnection> => {
			const [row] = (await asServer((ctx) => store.orbs.of.page({ thing: machine }, 1, ctx), context)).items;
			if (row === undefined) return fresh(machine);
			const { session, folder } = row;
			const from = await asServer((ctx) => sourceOf(row, ctx), context);
			const going = row.step === "starting";
			const start: Starting = {
				...{ folder, home: HOME, from, over: !going },
				up: going ? up(session) : Promise.resolve(),
			};
			const over = () => {
				start.over = true;
			};
			start.up.then(over, over);
			const connection = new Connection({
				transport: async (token, events, signal) => {
					const { url, sha } = await up(session);
					return openLink(portalAt(url), sha, token, events, signal);
				},
			});
			const http = connectionFetch(connection);
			return {
				host: {
					env: new StartingEnv({ connection, id: filesOf(machine), cwd: "/" }, start),
					hidden: [],
					platform: "posix",
					home: HOME as FolderPath,
					uploads: remoteUploadsDir({ os: "linux", home: HOME }),
					terminals: keptTerminals(connection),
					fetch: http.fetch,
				},
				close: () => {
					http.close();
					void connection.close();
				},
			};
		};
		self.contribute(MachineHosts, { kind: OrbKind.name, connect });

		/** Where the project comes from: its address, as an orb signed in to GitHub can clone it, and its branch. */
		const codeOf = async (session: SessionId, at: Place, context: Context) => {
			if (at === undefined) return undefined;
			const on = await reached({ things, keep: keep.value }, session, at.machine, context);
			if (on === undefined) return undefined;
			const git = async (...args: string[]) => {
				const done = await run(on, ["git", ...args], { cwd: at.folder, timeout: 20, env: {} }, context);
				return done.code === 0 ? done.out.trim() : "";
			};
			const origin = await git("remote", "get-url", "origin");
			if (origin === "") return undefined;
			return {
				from: origin.replace(/^(?:ssh:\/\/)?git@github\.com[:/]/, "https://github.com/"),
				branch: await git("branch", "--show-current"),
			};
		};
		/** Runs the project's `.agents/setup` as Amp does in its own projects' orbs, if there is one: answers what went wrong. */
		const setUp = async (env: ExecutionEnv, folder: string, ctx: Context): Promise<string> => {
			// Through a login shell, for the PATH the orb's tools are on; what it leaves running is ended with it.
			const script = "[ -x .agents/setup ] || exit 0; exec ./.agents/setup";
			try {
				const done = await run(env, ["bash", "-lc", script], { cwd: folder, timeout: SETUP_S, env: {} }, ctx);
				if (done.code === 0) return "";
				return `${SETUP}${done.err.trim().split("\n").at(-1) || `it ended with ${done.code}`}`;
			} catch (error) {
				return `${SETUP}${wordsOf(error)}`;
			}
		};
		/** The project cloned into the orb's `folder`, or an empty one: answers what went wrong. */
		const clone = async (env: ExecutionEnv, { from, branch, folder }: OrbRow, ctx: Context): Promise<string> => {
			const git = (...more: string[]) =>
				run(
					env,
					["git", "clone", "--quiet", ...more, "--", from, folder],
					{ cwd: HOME, timeout: 900, env: { GIT_TERMINAL_PROMPT: "0" } },
					ctx,
				);
			if (from !== "") {
				if ((await env.exists(`${folder}/.git`, ctx)).ok)
					await env.remove(folder, { recursive: true, force: true }, ctx);
				let done = branch === "" ? await git() : await git("--branch", branch);
				// A branch that only this Mac has.
				if (done.code !== 0 && branch !== "") done = await git();
				if (done.code === 0) {
					// A branch of its own, so that what is pushed from here is never the project's.
					const own = `pi/orb-${crypto.randomUUID().slice(0, 4)}`;
					const made = await run(
						env,
						["git", "checkout", "--quiet", "-b", own],
						{ cwd: folder, timeout: 60, env: {} },
						ctx,
					);
					return made.code === 0 ? setUp(env, folder, ctx) : made.err.trim();
				}
				await env.createDir(folder, { recursive: true }, ctx);
				return done.err.trim().split("\n").at(-1) || "git clone failed";
			}
			await env.createDir(folder, { recursive: true }, ctx);
			return folder === SCRATCH ? "" : NO_ORIGIN;
		};

		/** What was chosen for this session where it was begun, once; else for all. */
		const sizeFor = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Size> => {
			const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;
			if (parent !== null && parent !== undefined) {
				const [next] = (await store.next.one.page({ workspace: parent }, 1, ctx)).items;
				if (next !== undefined) await store.forgetNext({ workspace: parent }, ctx);
				if (next !== undefined && Date.now() - next.at < NEXT_MS) return next.size;
			}
			return (await store.chosen.all.page({}, 1, ctx)).items[0]?.size ?? FIRST_SIZE;
		};

		const start = async (row: OrbRow): Promise<void> => {
			const context = BACKGROUND_CONTEXT;
			let now = row;
			const put = (change: Partial<OrbRow>) => {
				now = { ...now, ...change };
				return asServer((ctx) => store.put(now, ctx), context);
			};
			try {
				if (now.thread === "") {
					const size = await asServer((ctx) => sizeFor(now.session, ctx), context);
					await put({ thread: await startOrb({ size, title: "Pi" }) });
				}
				for (const until = Date.now() + START_MS; now.url === ""; ) {
					await wait(READ_MS);
					const url = await portalOf(now.thread).catch((error) => {
						if (Date.now() > until) throw error;
						return undefined;
					});
					if (url !== undefined) await put({ url });
					else if (Date.now() > until) throw new PortalError("Amp took too long");
				}
				const portal = portalAt(now.url);
				const sha = await shaOf(now.url);
				// A connection of its own: everyone else's waits for this to be done.
				const connection = new Connection({
					transport: (token, events, signal) => openLink(portal, sha, token, events, signal),
				});
				const env = new RemoteExecutionEnv({ connection, id: filesOf(now.thing), cwd: HOME });
				const problem = await clone(env, now, context).finally(() => connection.close());
				await put({ step: "ready", problem });
			} catch (error) {
				reportError(`orbs: the one of ${now.session}`, error);
				await put({ step: "failed", problem: wordsOf(error) });
				if (now.thread !== "")
					await archiveOrb(now.thread).then(
						() => put({ away: 1 }),
						(why: unknown) => reportError(`orbs: putting ${now.thread} away`, why),
					);
			}
		};
		const starts = new Map<SessionId, Promise<void>>();
		/** Starts it once, to its end whoever waits: an orb half started is paid for all the same. */
		const begin = (row: OrbRow): Promise<void> => {
			const going = starts.get(row.session) ?? start(row).finally(() => starts.delete(row.session));
			starts.set(row.session, going);
			return going;
		};
		/** The session's orb once it is up, for a connection to it. */
		const up = async (session: SessionId) => {
			const now = () => asServer((ctx) => rowOf(session, ctx), BACKGROUND_CONTEXT);
			let row = await now();
			if (row?.step === "starting") {
				await begin(row);
				row = await now();
			}
			if (row === undefined) throw new PortalError("The Orb is gone");
			if (row.step !== "ready") throw new PortalError(`The Orb didn't start: ${row.problem}`);
			return { url: row.url, sha: await shaOf(row.url) };
		};

		/** Where the session would work without an orb: its own place, or its project's folder on this Mac. */
		const backOf = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Place> => {
			const at = await locationOf(session, ctx);
			if (at !== null && !(await isFresh(session, at.machine, ctx))) return at;
			const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;
			if (parent === null || parent === undefined) return undefined;
			return folderOf(parent, ctx);
		};
		/** The folder new sessions of `workspace` work in, or did before an orb was made their default. */
		const folderOf = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Place> => {
			const { location } = await nearestDefaults(workspace, ctx);
			if (location?.kind === "folder") {
				const { machine, folder } = location.location;
				const callerKey = callerKeyOf({ kind: "server" });
				const answer = await things.answerOf({ workspace, thing: machine, callerKey }, ctx);
				if (answer?.kind !== OrbKind.name) {
					await store.remember({ workspace, machine, folder }, ctx);
					return { machine, folder };
				}
			}
			const [kept] = (await store.sources.one.page({ workspace }, 1, ctx)).items;
			return kept === undefined ? undefined : { machine: kept.machine as MachineId, folder: kept.folder };
		};

		/** The session at work in an orb that is only being started: whatever it does there waits. */
		const place = async (session: SessionId, context: Context) => {
			const back = await asServer((ctx) => backOf(session, ctx), context);
			const scratch = await asServer(async (ctx) => {
				const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;
				return parent === (await things.pi({}, ctx));
			}, context);
			const code = scratch ? undefined : await codeOf(session, back, context);
			const folder = scratch ? SCRATCH : `${SCRATCH}/repo`;
			const by = { kind: "person", person: await asServer((ctx) => things.owner({}, ctx), context) } as const;
			const what = { workspace: session, name: "Orb", input: {}, by, key: session };
			const { thing } = await asServer((ctx) => makeThing(things, OrbKind, what, ctx), context);
			const row: OrbRow = {
				...{ session, thing, folder, thread: "", url: "", step: "starting", problem: "", away: 0 },
				...{ from: code?.from ?? "", branch: code?.branch ?? "" },
				...{ backMachine: back?.machine ?? "", backFolder: back?.folder ?? "" },
			};
			await asServer((ctx) => store.put(row, ctx), context);
			await move(session, thing as string, folder, context);
			void begin(row);
		};
		const move = (session: SessionId, machine: string, folder: string, context: Context) =>
			asServer(async (ctx) => {
				const agent = await agentOf(session, ctx);
				const main = agent.main.value;
				const location = { machine: machine as MachineId, folder: folder as FolderPath };
				await withTicks(agent, "configure")?.moveLocation(
					{ ...(main === null ? {} : { conversation: main }), location },
					ctx,
				);
			}, context);

		/** Whether the session is new and is to work in a fresh orb. */
		const wanted = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			const at = await locationOf(session, ctx);
			if (at === null || !(await isFresh(session, at.machine, ctx))) {
				// Its place's folder is remembered for when an orb is made the default there.
				const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;
				if (parent !== null && parent !== undefined) await folderOf(parent, ctx);
				return false;
			}
			const conversations = await (await agentOf(session, ctx)).conversations.watch(ctx);
			const fresh = conversations.value.rows.length === 0;
			await conversations.stop();
			return fresh;
		};
		const starting = async (session: SessionId, context: Context) => {
			const row = await asServer((ctx) => rowOf(session, ctx), context);
			if (row === undefined) {
				if (await asServer((ctx) => wanted(session, ctx), context)) await place(session, context);
			} else if (row.step === "starting") void begin(row);
			else if (row.step === "ready" && row.away === 1) {
				// An archived session may be read without its orb.
				const [kept] = await asServer((ctx) => things.archivedOf({ workspaces: [session] }, ctx), context);
				if (kept?.archived === true) return;
				await archiveOrb(row.thread, true);
				await asServer((ctx) => store.put({ ...row, away: 0 }, ctx), context);
			}
		};

		const tidy = async (context: Context) =>
			asServer(async (ctx) => {
				const rows = (await store.orbs.all.page({}, 500, ctx)).items;
				const out = rows.filter(({ away, thread }) => away === 0 && thread !== "");
				const archived = await things.archivedOf({ workspaces: out.map(({ session }) => session) }, ctx);
				const over = new Set(archived.filter((one) => one.archived).map(({ workspace }) => workspace as string));
				for (const row of out) {
					if (!over.has(row.session)) continue;
					await archiveOrb(row.thread);
					await store.put({ ...row, away: 1 }, ctx);
				}
			}, context);
		self.open(
			async (context) => {
				return setInterval(
					() =>
						void tidy(context).catch((error: unknown) => {
							if (!context.abortSignal?.aborted) reportError("orbs: putting away", error);
						}),
					TIDY_MS,
				);
			},
			(timer) => clearInterval(timer),
		);

		return {
			starting: async ({ session }, ctx) => {
				await starting(session, ctx).catch((error: unknown) =>
					reportError(`orbs: before ${session} starts`, error),
				);
				return null;
			},
			folder: async ({ workspace }, ctx) => {
				const { location } = await nearestDefaults(workspace, ctx);
				const machine = location?.kind === "folder" ? location.location.machine : location?.machine;
				const callerKey = callerKeyOf({ kind: "server" });
				const answer =
					machine === undefined ? undefined : await things.answerOf({ workspace, thing: machine, callerKey }, ctx);
				const orb = answer?.kind === OrbKind.name;
				if (workspace === (await things.pi({}, ctx))) return { project: false, orb, at: null };
				return { project: true, orb, at: (await folderOf(workspace, ctx)) ?? null };
			},
			leave: async ({ session }, ctx) => {
				const row = await rowOf(session, ctx);
				if (row === undefined || row.backMachine === "") return null;
				await move(session, row.backMachine, row.backFolder, ctx);
				await store.put({ ...row, step: "left" }, ctx);
				return null;
			},
			gone: async ({ session }, ctx) => {
				const row = await rowOf(session, ctx);
				if (row === undefined) return null;
				if (row.thread !== "" && row.away === 0) await archiveOrb(row.thread);
				await store.drop({ session }, ctx);
				return null;
			},
			tidy: async (_args, ctx) => {
				await tidy(ctx);
				return null;
			},
			beginning: async ({ machine }, ctx) => {
				const row = await ofThing(machine, ctx);
				return row.step === "starting" ? { folder: row.folder, home: HOME, from: await sourceOf(row, ctx) } : null;
			},
			cookie: async ({ machine, fresh }, ctx) => ({
				cookie: await cookieOf((await ofThing(machine, ctx)).url, fresh),
			}),
			ready: async ({ machine }, ctx) => up((await ofThing(machine, ctx)).session),
		};
	});
}

/** The file namespace of an orb's environments: the same on the server and workers. */
export const filesOf = (machine: string) => `tung.orbs:${machine}`;

/** The hooks on what Pi does with sessions: before one's worker starts, and after one is removed. */
export function serveHooks(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, orbsPlugin.id("hooks"), (self) => {
		const keeper = self.get(Keeper, {});
		const runtime = self.registry(ServerRuntime);
		const before = async (session: SessionId, context: Context) => {
			await runtime.value.host.root((ctx) => keeper.starting({ session }, ctx), context);
		};
		self.contribute(SessionRemoved, async (session, ctx) => {
			await keeper.gone({ session }, ctx);
		});
		self.contribute(
			WorkerRunnerWraps,
			(inner): WorkerRunner => ({
				start: async (address, context) => {
					await before(address.params.session, context);
					return inner.start(address, context);
				},
				stop: (session) => inner.stop(session),
				retry: (session) => inner.retry(session),
				remove: (session, context) => inner.remove(session, context),
				stored: (context) => inner.stored(context),
				state: () => inner.state(),
				pids: () => inner.pids(),
				reload: (context) => inner.reload(context),
			}),
		);
	});
}
