// What makes, lands and clears away the worktrees, one thing at a time in each repository. Server code of this plugin
// only: it checks no caller, and acts as the server.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	type Ctx,
	callerKeyOf,
	contribute,
	type FacetHost,
	type FolderPath,
	int,
	invalid,
	method,
	obj,
	opt,
	type PiRoamPrincipal,
	type Reference,
	reportError,
	SessionId,
	str,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { ServerRuntime, Things, type WorkerRunner, WorkerRunnerWraps } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults, SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { MovesFirst, Worktrees } from "./contract.server.ts";
import { Ending, LandAnswer, Look, Merged, Moved, Published, type Pull, PullLook, UpdateAnswer } from "./contract.ts";
import { OFFLINE, type Repo, Repositories, type Taken } from "./git.ts";
import { GitHub, HubError } from "./github.ts";
import { placeOf } from "./layout.ts";
import { inEnglish, messages } from "./messages.ts";
import { newName } from "./names.ts";
import { worktreesPlugin } from "./plugin.ts";
import { PullError, Pulls } from "./pulls.ts";
import { settingsAt } from "./settings.server.ts";
import { type Tree, TreeStore } from "./store.ts";
import { agentOf, locationOf, ProgramError, reached } from "./where.ts";

const HOUR = 60 * 60_000;
/** How often worktrees nobody needs any more are looked for. */
const TIDY = HOUR;
/** A spare nobody took for this long is taken away. */
const SPARE_KEPT = 7 * 24 * HOUR;

const ofSession = obj({ session: SessionId });
/** `agent`: the session's own agent asks, in the middle of its work. A person waits until it is done. */
const asked = obj({ session: SessionId, agent: opt(bool()) });

export const Keeper = worktreesPlugin.local("keeper", {
	version: 1,
	params: {},
	members: {
		look: method(ofSession, Look),
		/** How the session's work ends, or that it did, wherever it was pushed from. */
		ending: method(ofSession, Ending),
		begin: method(ofSession),
		/** The agent's own move, with what isn't committed of the files `take`; one that has a worktree only takes them. */
		enter: method(obj({ session: SessionId, take: arr(str()) }), Moved),
		update: method(asked, UpdateAnswer),
		land: method(asked, LandAnswer),
		leave: method(ofSession),
		/** The session's pull request on GitHub, through `gh` on its machine. */
		pull: method(ofSession, PullLook),
		publish: method(asked, Published),
		merge: method(obj({ session: SessionId, number: int(), head: str() }), Merged),
		/** Whether the place's folder is in a repository; where its sessions start in one, gets the next ready behind the answer. */
		place: method(obj({ workspace: WorkspaceId }), obj({ repository: bool() })),
		/** Before a session's worker starts: a new one's worktree is made, a restored one's put back. Never refuses. */
		starting: method(ofSession),
		/** Takes away what nobody needs any more: archived sessions' worktrees with nothing left in them, old spares. */
		tidy: method(obj({})),
		/** The session is gone for good. */
		gone: method(ofSession),
	},
});

/** A session's folder in a repository, and what reaches it. */
type Found = { readonly at: Location; readonly git: Repositories; readonly repo: Repo };

export function serveKeeper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(MovesFirst, { compose: (table) => table.map(({ value }) => value) });
	host.serve(Keeper, (_params, self) => {
		const store = self.get(TreeStore, {});
		const things = self.get(Things, {});
		const keep = self.registry(MachineConnections);
		const runtime = self.registry(ServerRuntime);
		const first = self.registry(MovesFirst);
		const lines = new Map<string, Promise<unknown>>();

		const asServer = <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context) =>
			runtime.value.host.root(run, context);
		/** One after another in each repository: two gits at once trip over each other's locks. */
		const inLine = <T>(machine: MachineId, root: string, run: () => Promise<T>): Promise<T> => {
			const key = `${machine}\n${root}`;
			const turn = (lines.get(key) ?? Promise.resolve()).then(run);
			const settled = turn.catch(() => {});
			lines.set(key, settled);
			void settled.then(() => {
				if (lines.get(key) === settled) lines.delete(key);
			});
			return turn;
		};
		const treeOf = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) =>
			(await store.trees.one.page({ session }, 1, ctx)).items[0];
		const allTrees = async (ctx: Ctx<PiRoamPrincipal>) => {
			const all: Tree[] = [];
			let after: string | undefined;
			do {
				const page = await store.trees.all.page({}, 200, ctx, after === undefined ? undefined : { after });
				all.push(...page.items);
				after = page.next;
			} while (after !== undefined);
			return all;
		};

		const envAt = (workspace: WorkspaceId, machine: MachineId, context: Context) =>
			reached({ things, keep: keep.value }, workspace, machine, context);
		const machineAt = async (
			workspace: WorkspaceId,
			machine: MachineId,
			context: Context,
		): Promise<Repositories | undefined> => {
			const env = await envAt(workspace, machine, context);
			return env === undefined ? undefined : new Repositories(env);
		};
		const repositoriesAt = async (workspace: WorkspaceId, machine: MachineId, context: Context) => {
			const git = await machineAt(workspace, machine, context);
			if (git === undefined) throw refused(messages.message("unreachable"));
			return git;
		};

		/** Where the session's main conversation works. */
		const placeNow = (session: SessionId, context: Context) => asServer((ctx) => locationOf(session, ctx), context);
		const move = (session: SessionId, { machine, folder }: Location, context: Context) =>
			asServer(async (ctx) => {
				const agent = await agentOf(session, ctx);
				const main = agent.main.value;
				await withTicks(agent, "configure")?.moveLocation(
					{ ...(main === null ? {} : { conversation: main }), location: { machine, folder } },
					ctx,
				);
			}, context);

		const find = async (session: SessionId, at: Location | null, context: Context): Promise<Found | undefined> => {
			if (at === null) return undefined;
			const git = await machineAt(session, at.machine, context);
			const repo = await git?.find(at.folder, context);
			return git === undefined || repo === undefined ? undefined : { at, git, repo };
		};

		/** The next worktree of the repository, made behind whoever took the last one; the deleting too. */
		const refill = (git: Repositories, workspace: WorkspaceId, machine: MachineId, root: string): void => {
			const context = BACKGROUND_CONTEXT;
			void inLine(machine, root, async () => {
				await git.prepare(root, context);
				await asServer((ctx) => store.putSpare({ machine, root, workspace, usedAt: Date.now() }, ctx), context);
			})
				.then(() => git.empty(root, context))
				.catch((error: unknown) => reportError("worktrees: getting the next one ready", error));
		};

		const begin = async (session: SessionId, { at, git, repo }: Found, ctx: Ctx<PiRoamPrincipal>) => {
			if (repo.linked) throw refused(messages.message("already"));
			const { root } = repo;
			const base = await git.branch(root, ctx);
			if (base === undefined) throw refused(messages.message("noBranch"));
			const taken = new Set((await allTrees(ctx)).map(({ name }) => name));
			const name = newName(taken);
			const tree: Tree = {
				session,
				machine: at.machine,
				root,
				name,
				...placeOf(root, name),
				base,
				home: at.folder,
				problem: "",
			};
			await inLine(at.machine, root, () => git.make(root, tree.path, tree.branch, ctx));
			// Kept before the session moves: a crash between the two leaves a worktree that is known.
			await store.put(tree, ctx);
			const folder = repo.below === "" ? tree.path : `${tree.path}/${repo.below}`;
			await move(session, { machine: at.machine, folder: folder as FolderPath }, ctx);
			refill(git, (await parentOf(session, ctx)) ?? session, at.machine, root);
		};
		const settingsOf = (workspace: WorkspaceId, context: Context) =>
			asServer((ctx) => settingsAt(workspace, ctx), context);
		const parentOf = (session: SessionId, context: Context) =>
			asServer(async (ctx) => (await ctx.get(Workspace, { workspace: session })).info.value.parent, context);

		/** The session's worktree with its git; refused without one. */
		const own = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			const tree = await treeOf(session, ctx);
			if (tree === undefined || tree.path === "") throw refused(messages.message("none"));
			return { tree, git: await repositoriesAt(session, tree.machine, ctx) };
		};
		/** The place the session is in, and whether finished work goes out through pull requests there. */
		const goes = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			const { pulls } = await settingsOf(session, ctx);
			return { place: await parentOf(session, ctx), pulls };
		};
		/** The way of `tree` through a pull request, its machine reached through `workspace`. */
		const pullsOf = async (tree: Tree, workspace: WorkspaceId, ctx: Context): Promise<Pulls> => {
			const env = await envAt(workspace, tree.machine, ctx);
			if (env === undefined) throw refused(messages.message("unreachable"));
			return new Pulls(new Repositories(env), new GitHub(env, tree.path), tree);
		};
		/** Refused while the agent works: what it is at would be lost, or go to two places. */
		const idle = async (session: SessionId, ctx: Context) => {
			const working = await asServer(async (server) => {
				const place = await server.get(Workspace, { workspace: session });
				const activity = await place.activity?.watch(server);
				if (activity === undefined) return false;
				const { attention } = activity.value;
				await activity.stop();
				return attention === "working";
			}, ctx);
			if (working) throw refused(messages.message("working"));
		};
		const committed = async ({ tree, git }: Awaited<ReturnType<typeof own>>, ctx: Context) => {
			const standing = await git.standing(tree.path, tree.base, ctx);
			if (standing.dirty > 0) throw refused(messages.message("dirty", standing.dirty));
			return standing;
		};

		/** The session's worktree with how many commits the base lacks; `undefined` where nothing was made, or not all is committed. */
		const workOf = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			const tree = await treeOf(session, ctx);
			if (tree === undefined || tree.path === "") return undefined;
			const git = await repositoriesAt(session, tree.machine, ctx);
			const { dirty, ahead } = await git.standing(tree.path, tree.base, ctx);
			if (dirty > 0 || (ahead === 0 && !(await git.worked(tree.path, tree.branch, ctx)))) return undefined;
			return { tree, ahead };
		};

		/** How the session's work stands now, and keeps it for the lists of sessions. */
		const endingOf = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<Ending> => {
			const tree = await treeOf(session, ctx);
			if (tree === undefined || tree.path === "") return NO_ENDING;
			const [kept] = (await store.endings.one.page({ session }, 1, ctx)).items;
			const git = await repositoriesAt(session, tree.machine, ctx);
			const head = await git.head(tree.path, ctx);
			const now = await endingAt(session, kept?.head === head ? kept : undefined, ctx);
			if (kept?.head !== head || kept.at !== now.at || kept.number !== now.number)
				await store.putEnding({ session, base: tree.base, head, ...now }, ctx);
			return now;
		};
		/** `kept`: how it stood at this very commit before. */
		const endingAt = async (
			session: SessionId,
			kept: Ending | undefined,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<Ending> => {
			const work = await workOf(session, ctx);
			if (work === undefined) return NO_ENDING;
			const { tree, ahead } = work;
			const { pulls } = await goes(session, ctx);
			let pull: Pull | undefined;
			let unsent = 0;
			if (pulls || (await store.requests.one.page({ session }, 1, ctx)).items.length > 0)
				try {
					({ pull, unsent } = await (await pullsOf(tree, session, ctx)).read(ctx));
				} catch (error) {
					if (!(error instanceof HubError || error instanceof ProgramError)) throw error;
					// GitHub can't be asked now. What was sent then is sent; else the press says what is missing.
					if (kept?.at === "sent" || kept?.at === "merged") return { at: kept.at, number: kept.number };
				}
			if (pull !== undefined && pull.state !== "closed" && unsent === 0)
				return { at: pull.state === "merged" ? "merged" : "sent", number: pull.number };
			if (ahead === 0) return { at: "landed", number: 0 };
			return pulls ? { at: "open", number: pull?.state === "open" ? pull.number : 0 } : { at: "land", number: 0 };
		};
		/** After something was done with the worktree; what was done stands, whatever comes of this look. */
		const lookAgain = (session: SessionId, ctx: Ctx<PiRoamPrincipal>) =>
			endingOf(session, ctx).catch((error: unknown) =>
				reportError(`worktrees: how the work of ${session} stands`, error),
			);

		/** Takes the worktree of a session nobody has open any more away, if its work is on the base. */
		const clear = async (tree: Tree, workspace: WorkspaceId, context: Ctx<PiRoamPrincipal>): Promise<void> => {
			if (tree.path === "") return;
			const git = await machineAt(workspace, tree.machine, context);
			if (git === undefined || !(await git.exists(tree.path, context))) return;
			const { dirty, ahead } = await git.standing(tree.path, tree.base, context);
			if (dirty > 0) return;
			// Merged on GitHub as one commit, its own are nowhere on the base: only the request knows.
			if (ahead > 0 && !(await cameBy(tree, workspace, context))) return;
			await inLine(tree.machine, tree.root, () => git.remove(tree.root, tree.path, tree.branch, context));
			await git.empty(tree.root, context);
		};
		const cameBy = async (tree: Tree, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> => {
			const { session } = tree;
			if ((await store.requests.one.page({ session }, 1, ctx)).items.length === 0) return false;
			return (await pullsOf(tree, workspace, ctx)).done(ctx).catch(() => false);
		};
		/** Looking there would wake the tree's machine for nobody. */
		const sleeps = async ({ session, machine }: Pick<Tree, "session" | "machine">, ctx: Ctx<PiRoamPrincipal>) => {
			if (first.value.length === 0) return false;
			const callerKey = callerKeyOf({ kind: "server" });
			const answer = await things.answerOf({ workspace: session, thing: machine, callerKey }, ctx);
			return first.value.some((one) => one.machine === answer?.kind);
		};
		const tidy = async (context: Context) => {
			await asServer(async (ctx) => {
				const pi = await things.pi({}, ctx);
				const trees: Tree[] = [];
				for (const tree of await allTrees(ctx)) if (!(await sleeps(tree, ctx))) trees.push(tree);
				const archived = await things.archivedOf({ workspaces: trees.map(({ session }) => session) }, ctx);
				const away = new Set(archived.filter((one) => one.archived).map(({ workspace }) => workspace as string));
				for (const tree of trees) {
					// Pushed by hand, or merged on GitHub's page: nobody told of it.
					if (!away.has(tree.session)) {
						await lookAgain(tree.session, ctx);
						continue;
					}
					await store.dropEnding({ session: tree.session }, ctx);
					await clear(tree, pi, ctx).catch((error: unknown) =>
						reportError(`worktrees: clearing away ${tree.path}`, error),
					);
				}
				for (const spare of (await store.spares.all.page({}, 200, ctx)).items) {
					if (Date.now() - spare.usedAt < SPARE_KEPT) continue;
					const git = await machineAt(spare.workspace, spare.machine, ctx).catch(() => undefined);
					if (git === undefined) continue;
					await inLine(spare.machine, spare.root, () => git.spend(spare.root, ctx));
					await store.dropSpare({ machine: spare.machine, root: spare.root }, ctx);
					await git.empty(spare.root, ctx);
				}
			}, context);
		};
		self.open(
			async (context) => {
				const pass = () =>
					void tidy(context).catch((error: unknown) => {
						if (!context.abortSignal?.aborted) reportError("worktrees: tidying up", error);
					});
				const first = setTimeout(pass, 60_000);
				const timer = setInterval(pass, TIDY);
				return { first, timer };
			},
			({ first, timer }) => {
				clearTimeout(first);
				clearInterval(timer);
			},
		);

		const starting = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			for (const one of first.value) await one.before(session, ctx);
			const tree = await treeOf(session, ctx);
			if (tree !== undefined) {
				if (tree.path === "") return;
				const git = await repositoriesAt(session, tree.machine, ctx);
				// Cleared away while the session was archived.
				if (!(await git.exists(tree.path, ctx)))
					await inLine(tree.machine, tree.root, () => git.restore(tree.root, tree.path, tree.branch, ctx));
				return;
			}
			const fresh = await asServer(async (server) => {
				const conversations = await (await agentOf(session, server)).conversations.watch(server);
				const { rows } = conversations.value;
				await conversations.stop();
				return rows.length === 0;
			}, ctx);
			if (!fresh) return;
			const at = await placeNow(session, ctx);
			// Alone on a machine of its own already. Its agent can still make one there.
			if (at !== null && (await sleeps({ session, machine: at.machine }, ctx))) return;
			const found = await find(session, at, ctx);
			if (found === undefined || found.repo.linked) return;
			const { git, repo } = found;
			// Not to start on old code. Whatever comes of it, the session starts.
			await inLine(found.at.machine, repo.root, () => git.freshen(repo.root, ctx)).catch((error: unknown) =>
				reportError(`worktrees: the newest of ${repo.root}`, error),
			);
			if (!(await settingsOf(session, ctx)).on) return;
			try {
				await begin(session, found, ctx);
			} catch (error) {
				// The session starts all the same, in the main folder, and says so.
				const problem = wordsOf(error);
				const { at, repo } = found;
				await store.put(
					{
						session,
						machine: at.machine,
						root: repo.root,
						path: "",
						name: "",
						branch: "",
						base: "",
						home: at.folder,
						problem,
					},
					ctx,
				);
				reportError(`worktrees: ${session} starts without one`, error);
			}
		};

		return {
			look: async ({ session }, ctx) => {
				const tree = await treeOf(session, ctx);
				if (tree !== undefined && tree.path !== "") {
					const git = await repositoriesAt(session, tree.machine, ctx);
					const [standing, shared, way] = await inWords(
						Promise.all([
							git.standing(tree.path, tree.base, ctx),
							git.shared(tree.path, ctx),
							goes(session, ctx),
						]),
					);
					return { repository: true, shared, ...standing, ...way };
				}
				const found = await find(session, await placeNow(session, ctx), ctx);
				if (found === undefined || found.repo.linked) return NOTHING;
				// On a branch as this plugin names them, the folder is a session's own already.
				const own = (await found.git.branch(found.repo.root, ctx))?.startsWith("pi/") === true;
				return { ...NOTHING, repository: !own };
			},
			ending: ({ session }, ctx) => inWords(endingOf(session, ctx)),
			begin: async ({ session }, ctx) => {
				await idle(session, ctx);
				const found = await find(session, await placeNow(session, ctx), ctx);
				if (found === undefined) throw refused(messages.message("noRepository"));
				await inWords(begin(session, found, ctx));
				return null;
			},
			enter: async ({ session, take }, ctx) => {
				const before = await treeOf(session, ctx);
				const fresh = before === undefined || before.path === "";
				if (fresh) {
					const found = await find(session, await placeNow(session, ctx), ctx);
					if (found === undefined) throw refused(messages.message("noRepository"));
					await inWords(begin(session, found, ctx));
				}
				const { tree, git } = await own(session, ctx);
				const { root, path, branch, base } = tree;
				let taken: Taken = { files: [], away: true };
				let problem = "";
				if (take.length > 0)
					try {
						taken = await inLine(tree.machine, root, () => git.take(root, tree.home, path, take, ctx));
					} catch (error) {
						// The session has moved all the same: what to do about the files is the agent's to see.
						if (!(error instanceof ProgramError)) throw error;
						problem = error.message;
					}
				const { folder = path } = (await placeNow(session, ctx)) ?? {};
				const left = await inWords(git.changed(root, ctx));
				return { folder, root, branch, base, fresh, took: [...taken.files], away: taken.away, problem, left };
			},
			update: async ({ session, agent = false }, ctx) => {
				const mine = await own(session, ctx);
				if (!agent) await idle(session, ctx);
				await inWords(committed(mine, ctx));
				const { tree, git } = mine;
				const way = (await goes(session, ctx)).pulls ? await pullsOf(tree, session, ctx) : undefined;
				const done = await inWords(
					inLine(tree.machine, tree.root, () =>
						way === undefined ? git.update(tree.path, tree.base, ctx) : way.update(ctx),
					),
				);
				await lookAgain(session, ctx);
				return done.kind === "conflict" ? { ...done, files: [...done.files] } : done;
			},
			land: async ({ session, agent = false }, ctx) => {
				if (!agent) await idle(session, ctx);
				const mine = await own(session, ctx);
				const { ahead } = await inWords(committed(mine, ctx));
				if (ahead === 0) throw refused(messages.message("nothing"));
				const { tree, git } = mine;
				const done = await inWords(
					inLine(tree.machine, tree.root, () => git.land(tree.root, tree.path, tree.base, ctx)),
				);
				await lookAgain(session, ctx);
				return done.kind === "conflict" ? { ...done, files: [...done.files] } : done;
			},
			pull: async ({ session }, ctx) => {
				const { tree } = await own(session, ctx);
				const way = await pullsOf(tree, session, ctx);
				const read = await inWords(way.read(ctx).catch(lacking));
				if ("lacks" in read) return read;
				const { pull, unsent } = read;
				if (pull === undefined) return { pull: null, unsent, ...LACKS_NOTHING };
				const [heard] = (await store.requests.one.page({ session }, 1, ctx)).items;
				const old = new Set(heard?.comments.split(" "));
				const comments = pull.comments.filter(({ id }) => !old.has(id));
				return { pull: { ...pull, comments }, unsent, ...LACKS_NOTHING };
			},
			publish: async ({ session, agent = false }, ctx) => {
				if (!agent) await idle(session, ctx);
				const mine = await own(session, ctx);
				const { ahead } = await inWords(committed(mine, ctx));
				if (ahead === 0) throw refused(messages.message("nothing"));
				const { tree } = mine;
				const way = await pullsOf(tree, session, ctx);
				const done = await inWords(inLine(tree.machine, tree.root, () => way.publish(ctx)));
				await store.hear({ session, comments: [] }, ctx);
				await lookAgain(session, ctx);
				return done;
			},
			merge: async ({ session, number, head }, ctx) => {
				await idle(session, ctx);
				const mine = await own(session, ctx);
				await inWords(committed(mine, ctx));
				const { tree } = mine;
				const way = await pullsOf(tree, session, ctx);
				const done = await inWords(inLine(tree.machine, tree.root, () => way.merge(number, head, ctx)));
				await lookAgain(session, ctx);
				return done;
			},
			leave: async ({ session }, ctx) => {
				await idle(session, ctx);
				const { tree, git } = await own(session, ctx);
				await move(session, { machine: tree.machine, folder: tree.home }, ctx);
				await store.drop({ session }, ctx);
				await inWords(inLine(tree.machine, tree.root, () => git.remove(tree.root, tree.path, tree.branch, ctx)));
				void git
					.empty(tree.root, BACKGROUND_CONTEXT)
					.catch((error: unknown) => reportError("worktrees: deleting one", error));
				return null;
			},
			place: async ({ workspace }, ctx) => {
				// Where the defaults name a machine that moves first, such as an orb, its plugin knows the folder on this Mac.
				const at = await asServer(async (server) => {
					const { location } = await nearestDefaults(workspace, server);
					const machine = location?.kind === "folder" ? location.location.machine : location?.machine;
					const callerKey = callerKeyOf({ kind: "server" });
					const kind =
						machine === undefined
							? undefined
							: (await things.answerOf({ workspace, thing: machine, callerKey }, server))?.kind;
					const mover = first.value.find((one) => one.machine === kind);
					if (mover !== undefined) return mover.folderOf(workspace, server);
					return location?.kind === "folder" ? location.location : undefined;
				}, ctx);
				if (at === undefined) return { repository: false };
				const { machine, folder } = at;
				const git = await machineAt(workspace, machine, ctx);
				const repo = await git?.find(folder, ctx);
				if (git === undefined || repo === undefined || repo.linked) return { repository: false };
				if ((await settingsOf(workspace, ctx)).on) refill(git, workspace, machine, repo.root);
				return { repository: true };
			},
			starting: async ({ session }, ctx) => {
				await starting(session, ctx).catch((error: unknown) =>
					reportError(`worktrees: before ${session} starts`, error),
				);
				return null;
			},
			tidy: async (_args, ctx) => {
				await tidy(ctx);
				return null;
			},
			gone: async ({ session }, ctx) => {
				const tree = await treeOf(session, ctx);
				if (tree === undefined) return null;
				await clear(tree, await things.pi({}, ctx), ctx).catch((error: unknown) =>
					reportError(`worktrees: clearing away ${tree.path}`, error),
				);
				await store.drop({ session }, ctx);
				return null;
			},
		};
	});
}

/**
 * Does something with the keeper to its end, whoever asked and however long they stay: git cut off in the middle of a
 * rebase or a delete leaves a mess, and a page may close at any time.
 */
export const toTheEnd = <T>(
	{ host }: Pick<ServerRuntime, "host">,
	does: (keeper: Reference<typeof Keeper>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
): Promise<T> => host.root(async (ctx) => does(await ctx.get(Keeper, {}), ctx), BACKGROUND_CONTEXT);

/** What other plugins may ask (`contract.server.ts`). */
export function serveWorktrees(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Worktrees, (_params, self) => {
		const keeper = self.get(Keeper, {});
		const store = self.get(TreeStore, {});
		const hasTree = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			const tree = (await store.trees.one.page({ session }, 1, ctx)).items[0];
			return tree !== undefined && tree.path !== "";
		};
		return {
			standing: async ({ session }, ctx) => {
				if (!(await hasTree(session, ctx))) return { dirty: 0, ahead: 0 };
				const { dirty, ahead } = await keeper.look({ session }, ctx);
				return { dirty, ahead };
			},
		};
	});
}

/** The hooks on what Pi does with sessions: before one's worker starts, and after one is removed. */
export function serveHooks(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, worktreesPlugin.id("hooks"), (self) => {
		const keeper = self.get(Keeper, {});
		const runtime = self.registry(ServerRuntime);
		self.contribute(SessionRemoved, async (session, ctx) => {
			await keeper.gone({ session }, ctx);
		});
		self.contribute(
			WorkerRunnerWraps,
			(inner): WorkerRunner => ({
				start: async (address, context) => {
					// The agent's first step reads its folder: it has to be the right one by then.
					await runtime.value.host.root(
						(ctx) => keeper.starting({ session: address.params.session }, ctx),
						context,
					);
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

const NOTHING: Look = { repository: false, shared: false, dirty: 0, ahead: 0, behind: 0, place: null, pulls: false };

const NO_ENDING: Ending = { at: "none", number: 0 };

const refused = (message: ReturnType<typeof messages.message>) =>
	invalid("args", `worktrees: ${inEnglish(message)}`, { message });

const LACKS_NOTHING = { lacks: "", host: "" } as const;
/** What has to be put in place first is an answer, not a failure: the person can do something about it. */
function lacking(error: unknown): PullLook {
	if (!(error instanceof HubError) || error.why === "github") throw error;
	return { pull: null, unsent: 0, lacks: error.why, host: error.message };
}

/** Git's refusals and GitHub's as the person reads them. */
async function inWords<T>(work: Promise<T>): Promise<T> {
	try {
		return await work;
	} catch (error) {
		if ((error instanceof ProgramError || error instanceof HubError) && OFFLINE.test(error.message))
			throw refused(messages.message("offline"));
		if (error instanceof ProgramError) throw refused(messages.message("git", error.message));
		if (error instanceof PullError) throw refused(messages.message(error.why));
		if (!(error instanceof HubError)) throw error;
		const { why, message } = error;
		throw refused(why === "notGitHub" || why === "github" ? messages.message(why, message) : messages.message(why));
	}
}

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
