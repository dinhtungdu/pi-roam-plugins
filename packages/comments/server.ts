// The comments on the server: who may see and write them (whoever may open the thing, always as themselves), and an agent's
// own, on what it may open; it answers only in its threads and those it was asked in.
import {
	allow,
	type Ctx,
	constant,
	defineFacet,
	deny,
	epochNow,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	type ThingId,
	until,
	uuidv7,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, callerOfPrincipal, Gives, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { finderOf } from "./agent-places.ts";
import { type Commented, deliver, mayAsk, nameOf, whereOf } from "./asking.ts";
import { AgentComments, type Asked, type Message, ThingComments, type Thread } from "./contract.ts";
import { askedIn, wordsOf } from "./parts.ts";
import { CommentStore, serveStore, type ThreadRow } from "./store.ts";

/** How many threads and messages of one thing are shown. */
const THREADS_MAX = 500;
const MESSAGES_MAX = 5_000;

type Server = Ctx<PiRoamPrincipal>;

export default defineFacet((host) => {
	serveStore(host);
	host.serve(
		ThingComments,
		({ workspace, thing }, _principal, { kind, name }, self) => {
			const store = self.get(CommentStore, {});
			const threads = self.liveQuery(store.threads.ofThing, { thing }, { first: THREADS_MAX });
			const messages = self.liveQuery(store.messages.ofThing, { thing }, { first: MESSAGES_MAX });
			const runtime = self.registry(ServerRuntime);
			const own = async (id: string, ctx: Server): Promise<ThreadRow> => {
				const row = (await store.threads.one.page({ id }, 1, ctx)).items[0];
				if (row === undefined || row.thing !== thing) throw invalid("args", "comments: no such thread here");
				return row;
			};
			/** Keeps the caller's message in `row`, then hands it to whom it asks; one that reached nobody is not kept. */
			const said = async (row: ThreadRow, parts: Message["parts"], fresh: boolean, ctx: Server) => {
				const principal = ctx.principal;
				if (principal?.kind !== "person") throw forbidden("comments: only a person writes here");
				if (wordsOf(parts).trim() === "") throw invalid("args", "comments: nothing written");
				const root = <T>(fn: (server: Server) => Promise<T>) => runtime.value.host.root(fn, ctx);
				const sessions = askedIn(parts);
				for (const session of sessions) await mayAsk(session, principal, ctx);
				const asked: Asked[] = await Promise.all(
					sessions.map(async (session) => ({
						session,
						name: await root((server) => nameOf(session, workspace, server)),
					})),
				);
				const id = uuidv7();
				const before = fresh ? [] : (await store.messages.ofThread.page({ thread: row.id }, 200, ctx)).items;
				const author = { kind: "person", person: principal.person, name: principal.name } as const;
				await store.put({ ...row, done: false, waiting: joined(row.waiting, asked) }, ctx);
				await store.say({ id, thread: row.id, thing, author, parts, asked, at: epochNow() }, ctx);
				const about: Commented = { workspace, thing, kind, name, thread: row, before, parts, author, id };
				try {
					for (const { session } of asked) await root((server) => deliver(session, about, server));
				} catch (error) {
					await store.drop({ thread: fresh ? row.id : "", message: id }, ctx);
					if (!fresh) await store.put(row, ctx);
					throw error;
				}
			};
			return {
				threads: self.derive(
					[threads, messages],
					([{ rows }, { rows: all }]) =>
						// Cast: a mention's subject came as JSON, though its schema doesn't say so.
						threadsOf(rows, all) as never,
				),
				start: async ({ anchor, parts }, ctx) => {
					const id = uuidv7();
					await said({ id, thing, anchor, done: false, waiting: [], at: epochNow() }, parts, true, ctx);
					return { thread: id };
				},
				say: async ({ thread, parts }, ctx) => {
					await said(await own(thread, ctx), parts, false, ctx);
					return null;
				},
				done: async ({ thread, done }, ctx) => {
					await store.put({ ...(await own(thread, ctx)), done }, ctx);
					return null;
				},
			};
		},
		{
			admit: ({ workspace, thing }, principal, self) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "person") return constant(NOT_YOURS);
				return self.derive([givesTo(self, workspace, caller)], ([gives]) => {
					const of = Object.hasOwn(gives, thing) ? gives[thing as ThingId] : undefined;
					return of === undefined ? NOT_YOURS : allow({ kind: of.kind, name: of.name });
				});
			},
		},
	);

	host.serve(
		AgentComments,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(CommentStore, {});
			const answered = async (id: string, text: string, ctx: Server): Promise<boolean> => {
				const row = (await store.threads.one.page({ id }, 1, ctx)).items[0];
				if (row === undefined) return false;
				const { items } = await store.messages.ofThread.page({ thread: id }, 200, ctx);
				const mine = items.find(({ author }) => author.kind === "agent" && author.session === session)?.author;
				const me = items.flatMap(({ asked }) => asked).find((one) => one.session === session) ?? mine;
				if (me === undefined) return false;
				await store.put({ ...row, waiting: row.waiting.filter((one) => one.session !== session) }, ctx);
				const author = { kind: "agent", session, name: me.name } as const;
				await store.say(
					{
						id: uuidv7(),
						thread: id,
						thing: row.thing,
						author,
						parts: text.trim() === "" ? [] : [text],
						asked: [],
						at: epochNow(),
					},
					ctx,
				);
				return true;
			};
			const runtime = self.registry(ServerRuntime);
			const own = session as unknown as WorkspaceId;
			/** The thing, where the session's agents may open it; as they see it at their own place unless they say where. */
			const opened = async (thing: ThingId, workspace: WorkspaceId, ctx: Server) => {
				const place = await ctx.get(Gives, { workspace, callerKey: callerKey({ kind: "worker", session }) });
				const gives = await until(place.answers, () => true, ctx).finally(() => place.release());
				const of = Object.hasOwn(gives, thing) ? gives[thing] : undefined;
				if (of === undefined || of.ticks.length === 0)
					throw invalid(
						"args",
						"comments: nothing you may open has this id there; give its `workspace` if it is elsewhere",
					);
				return { workspace, thing, kind: of.kind };
			};
			return {
				comment: async ({ thing, workspace = own, comments }, ctx) => {
					const at = await opened(thing, workspace, ctx);
					const root = <T>(fn: (server: Server) => Promise<T>) => runtime.value.host.root(fn, ctx);
					const find = await root((server) => finderOf(at, server));
					const all = comments.map(({ on, text }) => ({ id: uuidv7(), anchor: find(on), text }));
					const author = {
						kind: "agent",
						session,
						name: await root((server) => nameOf(session, workspace, server)),
					} as const;
					for (const { id, anchor, text } of all) {
						await store.put({ id, thing, anchor, done: false, waiting: [], at: epochNow() }, ctx);
						await store.say(
							{ id: uuidv7(), thread: id, thing, author, parts: [text], asked: [], at: epochNow() },
							ctx,
						);
					}
					return all.map(({ id }) => id);
				},
				takeBack: async ({ thread }, ctx) => {
					const { items } = await store.messages.ofThread.page({ thread }, 200, ctx);
					const mine = items.every(({ author }) => author.kind === "agent" && author.session === session);
					if (items.length === 0 || !mine)
						throw invalid("args", "comments: only a thread of yours that nobody else wrote in is taken back");
					for (const { id } of items) await store.drop({ thread, message: id }, ctx);
					return null;
				},
				read: async ({ thing, workspace = own, all = false }, ctx) => {
					await opened(thing, workspace, ctx);
					const rows = (await store.threads.ofThing.page({ thing }, THREADS_MAX, ctx)).items;
					const said = (await store.messages.ofThing.page({ thing }, MESSAGES_MAX, ctx)).items;
					return threadsOf(rows, said)
						.filter(({ done }) => all || !done)
						.map(({ id, anchor, done, messages }) => ({
							thread: id,
							on: whereOf(anchor),
							done,
							says: messages.map(({ author, parts }) => ({ by: author.name, text: wordsOf(parts) })),
						}));
				},
				reply: async ({ thread, text }, ctx) => {
					if (!(await answered(thread, text, ctx)))
						throw invalid("args", "comments: no such thread, or neither yours nor one you were asked in");
					return null;
				},
				ended: async ({ threads, text }, ctx) => {
					for (const id of threads) {
						const row = (await store.threads.one.page({ id }, 1, ctx)).items[0];
						if (row?.waiting.some((one) => one.session === session)) await answered(id, text, ctx);
					}
					return null;
				},
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(principal.kind === "worker" && principal.session === session ? allow({}) : NOT_ASKED),
		},
	);
});

const NOT_YOURS = deny("comments: only for a person who may open it");
const NOT_ASKED = deny("comments: only for the session's own agent");

function joined(now: readonly Asked[], more: readonly Asked[]): Asked[] {
	return [...now.filter(({ session }) => !more.some((one) => one.session === session)), ...more];
}

function threadsOf(rows: readonly ThreadRow[], messages: readonly (Message & { readonly thread: string })[]): Thread[] {
	const said = Map.groupBy(messages, ({ thread }) => thread);
	return rows
		.map(({ id, anchor, done, waiting, at }) => ({
			id,
			anchor,
			done,
			waiting,
			at,
			messages: (said.get(id) ?? [])
				.map(({ id: message, author, parts, asked, at: when }) => ({ id: message, author, parts, asked, at: when }))
				.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)),
		}))
		.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}
