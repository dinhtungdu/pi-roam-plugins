// How a session's work is proven by itself. Its agent's turn ends; what it changed is looked at, by rule and then by a cheap
// model; its points wait for the machine; an agent of its own in the same session, which can only read, use the app and put
// down what it saw, tries them; what failed goes back to the one who did the work, three times at most. Each session's steps
// come one after another, and all of it is kept, so that it goes on after a restart. Server code of this plugin only: it
// checks no caller.
import {
	BACKGROUND_CONTEXT,
	bool,
	type Ctx,
	contribute,
	type FacetHost,
	type MessageData,
	method,
	nullable,
	obj,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	str,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { benchOf } from "./bench.ts";
import { AGAIN, BUSY, besides, failedBack, listOf, missing, proving } from "./brief.ts";
import { mayBeSeen } from "./change.ts";
import { type Tried, TriedEntry } from "./contract.ts";
import { DRIVE_TOOLS, drives } from "./drive.ts";
import { Keeper, refused as refusing, saidOf } from "./keeper.ts";
import { messages } from "./messages.ts";
import { checksPlugin } from "./plugin.ts";
import { masked, tallyOf } from "./points.ts";
import { Proving } from "./proofs.ts";
import { freshRound, type Round, RoundStore } from "./rounds.ts";
import { provesIn } from "./settings.server.ts";
import { ChecksStore } from "./store.ts";
import { PROVER, TOOLS } from "./tools.ts";
import { agentOf } from "./where.ts";

/** How often work goes back in a row before the person hears of it instead. */
export const ROUNDS = 3;
/** All it has: it reads, uses the app, and puts down what it saw. */
const GIVEN = ["read", DRIVE_TOOLS, TOOLS];
/** The longest one session's points may take (ms), and how often it is looked whether all goes on. */
const LONGEST = 45 * 60_000;
const LOOK = 60_000;
/** How often files may change under the one who tries before it is left. */
const MOVES = 3;

type Server = Ctx<PiRoamPrincipal>;
const How = { failed: nullable(str()), stopped: bool() };
type How = { readonly failed: string | null; readonly stopped: boolean };

/** How one session's work is proven. */
export const Prover = checksPlugin.local("prover", {
	version: 1,
	params: { session: SessionId },
	members: {
		/** Its agent begins to work. */
		began: method(obj({})),
		/** Its points were said, for the work it is at. */
		said: method(obj({})),
		/** Its agent's turn ended. */
		ended: method(obj(How)),
		/** A turn of the agent `conversation` that tries its points ended. */
		tried: method(obj({ conversation: str(), ...How })),
		/** Its agent says that the work is done, in the middle of its turn: whether it is to be tried once that ends. */
		finished: method(obj({}), obj({ proves: bool() })),
		/** Proves its points, asked for by someone. */
		ask: method(obj({})),
		/** The machine is free for it; `begun: false`: it doesn't need it now. */
		begin: method(obj({}), obj({ begun: bool() })),
		/** Stops it. */
		leave: method(obj({})),
		/** Whether what goes on still does. */
		look: method(obj({})),
	},
});

/** Whose turn it is: one session's points at a time on each machine. It is held for the plugin's life. */
const Line = checksPlugin.local("line", { version: 1, params: {}, members: { go: method(obj({})) } });

/** Does something with how a session's work is proven to its end, behind whoever said so. */
export function toProver(
	{ host }: Pick<ServerRuntime, "host">,
	session: SessionId,
	does: (prover: Awaited<ReturnType<typeof proverAt>>, ctx: Server) => Promise<unknown>,
): void {
	void host
		.root(async (ctx) => void (await does(await proverAt(session, ctx), ctx)), BACKGROUND_CONTEXT)
		.catch(said("proving a session's work"));
}
const proverAt = (session: SessionId, ctx: Server) => ctx.get(Prover, { session });

/** Whether the session's agent, or one it sent off and waits for, is at work: its turn isn't the last word then. */
export async function isAtWork(session: SessionId, server: Server): Promise<boolean> {
	const { state } = await (await server.get(SessionControl, { session })).answer({}, server);
	if (state === "working") return true;
	const own = (await (await server.get(RoundStore, {})).rounds.one.page({ session }, 1, server)).items[0];
	const subagents = await (await agentOf(session, server)).subagents.watch(server);
	const { rows } = subagents.value;
	await subagents.stop();
	return rows.some(({ run, conversation }) => run.kind === "busy" && conversation !== own?.conversation);
}

export function serveProver(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Prover, ({ session }, self) => {
		const store = self.get(RoundStore, {});
		const goals = self.get(ChecksStore, {});
		const keeper = self.get(Keeper, { session });
		const points = self.get(Proving, { session });
		const runtime = self.registry(ServerRuntime);
		let last: Promise<unknown> = Promise.resolve();
		const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
			const turn = last.then(run);
			last = turn.catch(() => undefined);
			return turn;
		};
		const asServer = <T>(does: (server: Server) => Promise<T>, ctx: Server) => runtime.value.host.root(does, ctx);
		const now = async (ctx: Server) =>
			(await store.rounds.one.page({ session }, 1, ctx)).items[0] ?? freshRound(session);
		const put = async (change: Partial<Round>, ctx: Server): Promise<Round> => {
			const next = { ...(await now(ctx)), ...change };
			await store.put(next, ctx);
			return next;
		};
		const next = () =>
			void runtime.value.host
				.root(async (ctx) => void (await (await ctx.get(Line, {})).go({}, ctx)), BACKGROUND_CONTEXT)
				.catch(said("whose turn it is"));
		const control = <T>(
			does: (held: Awaited<ReturnType<typeof controlAt>>, server: Server) => Promise<T>,
			ctx: Server,
		) => asServer(async (server) => does(await controlAt(session, server), server), ctx);
		const bench = <T>(does: (held: Awaited<ReturnType<typeof benchOf>>, server: Server) => Promise<T>, ctx: Server) =>
			asServer(async (server) => does(await benchOf(session, server), server), ctx);
		const tell = (id: string, text: string, conversation: string, ctx: Server) =>
			bench(
				(held, server) =>
					held.tell({ conversation: conversation as ConversationKey, name: PROVER, id, text }, server),
				ctx,
			);

		/** The agent that tried is let go: it proves no more, and what it cost is the session's. */
		const dismiss = async ({ conversation }: Round, ctx: Server) => {
			if (conversation === "") return;
			await points.end({ by: session, conversation }, ctx);
			try {
				await asServer(async (server) => {
					const key = conversation as ConversationKey;
					await (await controlAt(session, server)).stop({ conversation: key }, server);
					await withTicks(await agentOf(session, server), "archive")?.archiveAgent(
						{ conversation: key, archived: true },
						server,
					);
					await (await benchOf(session, server)).close({ conversation: key }, server);
				}, ctx);
			} catch (error) {
				if (isReleased(error)) throw error;
				reportError("checks: letting the agent go that proved", error);
			}
		};
		/** It came to nothing, or is not to go on. */
		const drop = async (row: Round, change: Partial<Round>, ctx: Server) => {
			// Written first: the end of its run is no news then.
			await put({ state: "", conversation: "", reminded: false, ...change }, ctx);
			await dismiss(row, ctx);
			next();
		};
		/** What the session's points come to, once they were tried. Cut off by a restart, all of it is done again. */
		const settle = async (row: Round, ctx: Server, words = "") => {
			// Written first: the end of its agent's run is no news then.
			await put({ state: "ends" }, ctx);
			await dismiss(row, ctx);
			const all = await points.points({}, ctx);
			const { tree } = await keeper.files({}, ctx);
			const { all: count, proven, failed: wrong, unchecked } = tallyOf(all);
			const failed = wrong > 0 ? row.failed + 1 : 0;
			const then: Tried["then"] = failed === 0 ? "done" : failed < ROUNDS ? "again" : "over";
			const more = then === "done" ? masked(besides(words)) : "";
			const data: Tried = {
				all: count,
				proven,
				failed: wrong,
				unchecked,
				then,
				...(more === "" ? {} : { besides: more }),
			};
			const id = `tried:${row.conversation}`;
			if (then === "done") await bench((held, server) => held.write({ id, data }, server), ctx);
			else
				await control(
					(held, server) =>
						held.send(
							{
								text: failedBack(all, then === "over"),
								author: { kind: "plugin", plugin: checksPlugin.name, name: PROVER },
								requestId: id,
								whenBusy: "followUp",
								entry: { kind: TriedEntry.kind, data },
							},
							server,
						),
					ctx,
				);
			const over = {
				state: "",
				conversation: "",
				reminded: false,
				moved: 0,
				looked: tree,
				trouble: "",
				failed,
			} as const;
			await put(failed === 0 ? { ...over, settled: true, said: false } : over, ctx);
			next();
		};
		const wait = async (change: Partial<Round>, ctx: Server) => {
			const { machine } = await keeper.files({}, ctx);
			await put(
				{ state: "waits", since: Date.now(), machine, conversation: "", reminded: false, trouble: "", ...change },
				ctx,
			);
			next();
		};
		/**
		 * Says what should be true where that isn't said, for the change there is, and answers which points are of a mended
		 * fault. `nothing`: nobody can see it, press, run or call it. `later`: its work isn't done. `how`: someone `asked`, or
		 * its agent's turn `ended`, or that agent says itself that it `finished`, which needs no second opinion.
		 */
		const drawn = async (
			row: Round,
			how: "asked" | "ended" | "finished",
			ctx: Server,
		): Promise<number[] | "nothing" | "later"> => {
			const change = await keeper.changed({ base: row.base }, ctx);
			const old = await points.points({}, ctx);
			if (how === "asked" ? change.files.length === 0 : !mayBeSeen(change.files)) return "nothing";
			// Files changed by whoever, in a session that nobody asked for anything yet.
			if ((await bench((held, server) => held.asked({}, server), ctx)).text === "") return "nothing";
			const { text: patch } = await keeper.patch(change, ctx);
			// What was said for this work is to be proven, whatever a look at the change comes to.
			const given = how === "finished" && row.said && old.length > 0;
			const judged = await bench(
				(held, server) => held.judge({ files: change.files, patch, points: old.map(({ text }) => text) }, server),
				ctx,
			).catch((error: unknown) => {
				if (!given || isReleased(error)) throw error;
				reportError("checks: looking at a change", error);
				return null;
			});
			if (judged === null) return given ? [] : "nothing";
			if (how === "ended" && !judged.done) return "later";
			if (how !== "asked" && !judged.seen && !given) return "nothing";
			const texts = listOf(
				old,
				row.said,
				judged.points.map(({ text }) => text),
			);
			if (texts.length === 0) return "nothing";
			const { refused } = await points.say({ points: texts }, ctx);
			if (refused !== "") throw new Error(`checks: ${refused}`);
			const mends = new Set(judged.points.filter((one) => one.mends).map(({ text }) => text));
			return (await points.points({}, ctx)).filter(({ text }) => mends.has(text)).map(({ id }) => id);
		};

		const ended = async ({ failed, stopped }: How, ctx: Server) => {
			const before = await now(ctx);
			if (before.state === "ends") await settle(before, ctx);
			const row = await now(ctx);
			const goal = (await goals.sessions.one.page({ session }, 1, ctx)).items[0];
			// A goal runs the project's own checks first, and says when it is over.
			if (goal?.going === true || (await asServer((server) => isAtWork(session, server), ctx))) return;
			const { tree } = await keeper.files({}, ctx);
			if (isGoing(row)) {
				// Its points are tried on the files there are, or will be: nothing new.
				if (tree === row.looked) return row.state === "waits" ? next() : undefined;
				await drop(row, {}, ctx);
			}
			if (failed !== null || stopped || tree === row.looked) return;
			const inOrder = await asServer(
				async (server) => drives(runtime.value) && (await provesIn(session, server)),
				ctx,
			);
			if (!inOrder) return;
			const { answers } = await control((held, server) => held.answer({}, server), ctx);
			const author = answers.at(-1)?.author;
			// It mended what failed: the points are what they were. Otherwise someone wants something, and it counts anew.
			const mended = row.failed > 0 && author?.kind === "plugin" && author.plugin === checksPlugin.name;
			// Kept while it is looked at: cut off by a restart, it is looked at again.
			if (!mended) await put({ state: "looks" }, ctx);
			const mends = mended ? row.mends : await drawn(row, "ended", ctx);
			if (mends === "later") return void (await put({ state: "" }, ctx));
			if (mends === "nothing") return void (await put({ state: "", looked: tree }, ctx));
			await wait({ looked: tree, mends, failed: mended ? row.failed : 0, moved: 0 }, ctx);
		};

		const finished = async (ctx: Server): Promise<boolean> => {
			const before = await now(ctx);
			if (before.state === "ends") await settle(before, ctx);
			const row = await now(ctx);
			const inOrder = await asServer(
				async (server) => drives(runtime.value) && (await provesIn(session, server)),
				ctx,
			);
			if (!inOrder) return false;
			const { tree } = await keeper.files({}, ctx);
			if (tree === row.looked && isGoing(row)) return true;
			// Looked at before as it is: there was nothing to try, or it was tried.
			if (tree === row.looked && row.trouble === "")
				return (await points.points({}, ctx)).some(({ last }) => last?.tree === tree);
			if (isGoing(row)) await drop(row, {}, ctx);
			// On its way to mend what failed: its points are what they were.
			const mended = row.failed > 0 && row.failed < ROUNDS;
			const mends = mended ? row.mends : await drawn(row, "finished", ctx);
			if (mends === "nothing" || mends === "later") {
				await put({ state: "", looked: tree }, ctx);
				return false;
			}
			await wait({ looked: tree, mends, failed: mended ? row.failed : 0, moved: 0 }, ctx);
			return true;
		};

		/** Begins the agent that tries the points. */
		const begin = async (ctx: Server): Promise<boolean> => {
			const row = await now(ctx);
			if (row.state !== "waits") return false;
			// The end of its turn says what is to be tried then.
			if (await asServer((server) => isAtWork(session, server), ctx)) return false;
			const change = await keeper.changed({ base: row.base }, ctx);
			const { text: patch } = await keeper.patch(change, ctx);
			const { tree } = await keeper.files({}, ctx);
			const { conversation, asked } = await bench(
				async (held, server) => ({
					...(await held.open({}, server)),
					asked: (await held.asked({}, server)).text,
				}),
				ctx,
			);
			// Known before it does anything: after a restart it is found again, and no second one begins.
			await put({ state: "tries", since: Date.now(), conversation, looked: tree, reminded: false }, ctx);
			await asServer(async (server) => {
				const agent = await agentOf(session, server);
				const there = await agent.subagents.watch(server);
				const before = there.value.rows.filter(({ name }) => name === PROVER);
				await there.stop();
				for (const one of before)
					await withTicks(agent, "archive")?.archiveAgent(
						{ conversation: one.conversation, archived: true },
						server,
					);
				const spawns = withTicks(agent, "spawn");
				if (spawns === undefined) throw new Error("checks: no agent can be begun in this session");
				await spawns.addAgent({ conversation, name: PROVER, tools: GIVEN }, server);
			}, ctx);
			const { refused } = await points.let({ by: session, conversation }, ctx);
			if (refused !== "") throw new Error(`checks: ${refused}`);
			await tell(`prove:${conversation}`, proving({ asked, change, patch, mends: row.mends }), conversation, ctx);
			return true;
		};

		const tried = async ({ conversation, failed, stopped }: How & { readonly conversation: string }, ctx: Server) => {
			const row = await now(ctx);
			if (row.state !== "tries" || row.conversation !== conversation) return;
			if (stopped) return drop(row, { trouble: trouble("proofStopped") }, ctx);
			const { tree } = await keeper.files({}, ctx);
			if (tree !== row.looked) {
				if (row.moved + 1 >= MOVES) return drop(row, { trouble: trouble("proofMoved") }, ctx);
				await drop(row, { moved: row.moved + 1 }, ctx);
				// Whoever is at it says when the files are to be looked at again.
				if (await asServer((server) => isAtWork(session, server), ctx)) return;
				return wait({ looked: tree }, ctx);
			}
			const { answers } = await control(
				(held, server) => held.answer({ conversation: conversation as ConversationKey }, server),
				ctx,
			);
			// Woken again by the next look.
			if (failed === null && answers.at(-1)?.text.trim().endsWith(BUSY)) return;
			const left = (await points.points({}, ctx))
				.filter(({ last }) => last?.conversation !== conversation)
				.map(({ id }) => id);
			if (left.length > 0) {
				if (failed === null && !row.reminded) {
					await put({ reminded: true }, ctx);
					return void (await tell(`missing:${conversation}`, missing(left), conversation, ctx));
				}
				const why = failed === null ? "It ended before this was tried." : `It couldn't be tried: ${failed}`;
				await points.pass({ conversation, points: left, why: why.slice(0, 900) }, ctx);
			}
			await settle(row, ctx, failed === null ? answers.at(-1)?.text : "");
		};

		/** Whoever hears of it sees why, in the pane. */
		const minding = async (work: () => Promise<unknown>, ctx: Server) => {
			try {
				await work();
			} catch (error) {
				// Pi stops, or this plugin is loaded anew: it goes on from what is kept.
				if (isReleased(error)) return null;
				reportError("checks: proving a session's work", error);
				const row = await now(ctx);
				await drop(row, { trouble: JSON.stringify(saidOf(error)) }, ctx);
			}
			return null;
		};
		return {
			began: (_args, ctx) =>
				inTurn(async () => {
					const row = await now(ctx);
					if (row.base !== null && !row.settled) return null;
					try {
						const base = await keeper.base({}, ctx);
						await put({ base, settled: false, failed: 0 }, ctx);
					} catch {
						// In no repository there is nothing to hold its work against, and nothing to prove.
					}
					return null;
				}),
			said: (_args, ctx) =>
				inTurn(async () => {
					await put({ said: true }, ctx);
					return null;
				}),
			ended: (how, ctx) =>
				inTurn(async () => {
					try {
						await keeper.files({}, ctx);
					} catch {
						return null;
					}
					return minding(() => ended(how, ctx), ctx);
				}),
			tried: (how, ctx) => inTurn(() => minding(() => tried(how, ctx), ctx)),
			finished: (_args, ctx) =>
				inTurn(async () => {
					try {
						await keeper.files({}, ctx);
					} catch {
						// In no repository there is nothing to prove.
						return { proves: false };
					}
					let failed: unknown;
					let proves = false;
					await minding(async () => {
						try {
							proves = await finished(ctx);
						} catch (error) {
							failed = error;
							throw error;
						}
					}, ctx);
					if (failed !== undefined) throw failed;
					return { proves };
				}),
			ask: (_args, ctx) =>
				inTurn(async () => {
					const row = await now(ctx);
					if (isGoing(row)) return null;
					if (!drives(runtime.value)) throw refusing(messages.message("noDrive"));
					if ((await points.points({}, ctx)).length > 0) {
						const { tree } = await keeper.files({}, ctx);
						await wait({ looked: tree, failed: 0, moved: 0 }, ctx);
						return null;
					}
					const mends = await drawn(row, "asked", ctx);
					if (mends === "nothing" || mends === "later") throw refusing(messages.message("nothingChanged"));
					const { tree } = await keeper.files({}, ctx);
					await wait({ looked: tree, mends, failed: 0, moved: 0 }, ctx);
					return null;
				}),
			begin: (_args, ctx) =>
				inTurn(async () => {
					let begun = false;
					await minding(async () => {
						begun = await begin(ctx);
					}, ctx);
					return { begun };
				}),
			leave: (_args, ctx) =>
				inTurn(async () => {
					const row = await now(ctx);
					if (isGoing(row)) await drop(row, { trouble: trouble("proofStopped") }, ctx);
					return null;
				}),
			look: (_args, ctx) =>
				inTurn(async () => {
					const row = await now(ctx);
					if (row.state === "looks") return minding(() => ended({ failed: null, stopped: false }, ctx), ctx);
					if (row.state === "ends") return minding(() => settle(row, ctx), ctx);
					if (row.state !== "tries") return null;
					return minding(async () => {
						if (Date.now() - row.since > LONGEST) {
							const all = await points.points({}, ctx);
							const left = all.filter(({ last }) => last?.conversation !== row.conversation).map(({ id }) => id);
							await points.pass(
								{ conversation: row.conversation, points: left, why: "It took too long to try." },
								ctx,
							);
							return settle(row, ctx);
						}
						const key = row.conversation as ConversationKey;
						const { state, answers } = await control(
							(held, server) => held.answer({ conversation: key }, server),
							ctx,
						);
						if (state === "working") return;
						if (answers.at(-1)?.text.trim().endsWith(BUSY))
							return tell(`again:${row.conversation}:${Date.now()}`, AGAIN, row.conversation, ctx);
						// Its end was heard by nobody.
						if (answers.length > 0)
							return tried({ conversation: row.conversation, failed: null, stopped: false }, ctx);
						if (Date.now() - row.since < LOOK) return;
						// Cut off before it was told anything.
						if (row.moved + 1 >= MOVES) return drop(row, { trouble: trouble("proofLost") }, ctx);
						await drop(row, { moved: row.moved + 1 }, ctx);
						return wait({ looked: row.looked }, ctx);
					}, ctx);
				}),
		};
	});
	host.serve(Line, (_params, self) => {
		const store = self.get(RoundStore, {});
		const runtime = self.registry(ServerRuntime);
		const things = self.get(Things, {});
		let going = false;
		let again = false;
		const go = async (ctx: Server): Promise<void> => {
			const rows = [
				...(await store.rounds.in.page({ state: "tries" }, 200, ctx)).items,
				...(await store.rounds.in.page({ state: "waits" }, 200, ctx)).items,
			];
			if (rows.length === 0) return;
			// One in the Archive does nothing, and holds up nobody.
			const live = new Set<string>(
				(await things.archivedOf({ workspaces: rows.map(({ session }) => session) }, ctx))
					.filter(({ archived }) => archived === false)
					.map(({ workspace }) => workspace),
			);
			for (const row of rows)
				if (!live.has(row.session)) await store.put({ ...row, state: "", conversation: "" }, ctx);
			const there = rows.filter(({ session }) => live.has(session));
			const taken = new Set(there.filter(({ state }) => state === "tries").map(({ machine }) => machine));
			for (const { session, machine } of there
				.filter(({ state }) => state === "waits")
				.toSorted((a, b) => a.since - b.since)) {
				if (taken.has(machine)) continue;
				const { begun } = await runtime.value.host.root(
					async (server) => (await proverAt(session, server)).begin({}, server),
					ctx,
				);
				if (begun) taken.add(machine);
			}
		};
		return {
			// Not waited for by the session whose step asks: that one comes after it.
			go: async () => {
				again = true;
				if (going) return null;
				going = true;
				void runtime.value.host
					.root(async (ctx) => {
						while (again) {
							again = false;
							await go(ctx);
						}
					}, BACKGROUND_CONTEXT)
					.catch(said("whose turn it is"))
					.finally(() => {
						going = false;
					});
				return null;
			},
		};
	});
	contribute(host, checksPlugin.id("proves"), (self) => {
		const store = self.get(RoundStore, {});
		const line = self.get(Line, {});
		const runtime = self.registry(ServerRuntime);
		const look = () =>
			void runtime.value.host
				.root(async (ctx) => {
					const items: Round[] = [];
					for (const state of ["looks", "tries", "ends"] as const)
						items.push(...(await store.rounds.in.page({ state }, 200, ctx)).items);
					for (const { session } of items) toProver(runtime.value, session, (prover, at) => prover.look({}, at));
					await line.go({}, ctx);
				}, BACKGROUND_CONTEXT)
				.catch(said("looking after the proofs"));
		self.open(
			async () => {
				// What a stop of the server cut off goes on.
				look();
				return setInterval(look, LOOK);
			},
			(timer) => clearInterval(timer),
		);
		self.contribute(SessionRemoved, async (session, ctx) => {
			await store.drop({ session }, ctx);
		});
	});
}

export const isGoing = ({ state }: Pick<Round, "state">) => state === "waits" || state === "tries";
/** Something of it is still to come: it is looked at, tried, or what came of it isn't said yet. */
export const goesOn = ({ state }: Pick<Round, "state">) => state !== "";
const controlAt = (session: SessionId, server: Server) => server.get(SessionControl, { session });
const trouble = (key: "proofStopped" | "proofMoved" | "proofLost"): string =>
	JSON.stringify(messages.message(key) as MessageData);
const isReleased = (error: unknown) => (error as { readonly code?: unknown } | null)?.code === "released";
const said = (what: string) => (error: unknown) => {
	if (!isReleased(error)) reportError(`checks: ${what}`, error);
};
