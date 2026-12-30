// Answers a session's agents with what was said in other sessions. Pi's own message index finds it (`SessionSearch`, which
// only a person may ask, so it is asked as the Pi's owner); each hit is then read as somebody Pi lets read it: the asking
// session's agents where a person gave them a role there, else the owner, but only while the owner works in the asking
// session (holds Send there), so nothing reaches a session its owner isn't in. A session outside the asking one's project
// is left out; a session in no project (Alfred's, at the top) looks everywhere. Pi checks each read itself.
import type { Host as ChordHost } from "@earendil-works/chord";
import {
	allow,
	type CallerKey,
	type Ctx,
	callerKeyOf,
	constant,
	defineFacet,
	deny,
	forbidden,
	Locate,
	NOT_ASKED,
	type PiRoamPrincipal,
	type SessionId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SessionSearch } from "@earendil-works/pi-roam/v1/search";
import { People, ServerRuntime, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type Found, type Read, Recall } from "./contract.ts";

const PROJECT = "pi.coding.project";
/** How many of the index's hits are judged before giving up on more. */
const CANDIDATES = 100;

export default defineFacet((host) => {
	host.serve(
		Recall,
		(_params, _principal, { session }, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				search: async (args, ctx) => search(await asking(runtime.value.host, session, ctx), args, ctx),
				read: async (args, ctx) => read(await asking(runtime.value.host, session, ctx), args, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "worker"
						? allow({ session: principal.session })
						: deny("recall: a session's agents only"),
				),
		},
	);
});

type Host = ChordHost<PiRoamPrincipal>;

/** Who asks and for whom: the session, its agents, its owner if the owner works there, and its project. */
type Asking = Awaited<ReturnType<typeof asking>>;

async function asking(host: Host, session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const agents: PiRoamPrincipal = { kind: "worker", session };
	const named = await (await ctx.get(People, {})).owner({}, ctx);
	const owner: PiRoamPrincipal = { kind: "person", person: named.person, name: named.name };
	const asked = { host, session, agents, owner: null as PiRoamPrincipal | null, project: null as string | null };
	const works = await ticksOf(host, session, callerKeyOf({ kind: "person", person: named.person }), ctx);
	if (works.includes("send")) asked.owner = owner;
	const path = await pathAs(asked, agents, session, ctx);
	asked.project = path?.findLast((row) => row.kind === PROJECT)?.workspace ?? null;
	return asked;
}

/** The ticks `caller` holds on session `other`'s agents: asked as the server, as Pi lets a worker ask only of its own. */
function ticksOf(host: Host, other: SessionId, callerKey: CallerKey, ctx: Ctx<PiRoamPrincipal>) {
	return host.root(async (server) => {
		const access = await server.get(SessionAccess, { session: other, callerKey });
		try {
			return (access.state.value.kind === "live" ? access.answer.value?.ticks : undefined) ?? [];
		} finally {
			access.release();
		}
	}, ctx);
}

/** Whom `other` is read as: the agents where they may, else the owner where they work here and may; `null`: nobody. */
async function readerOf(asked: Asking, other: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	if ((await ticksOf(asked.host, other, callerKeyOf({ kind: "agent", session: asked.session }), ctx)).includes("read"))
		return asked.agents;
	if (asked.owner?.kind !== "person") return null;
	const ticks = await ticksOf(asked.host, other, callerKeyOf({ kind: "person", person: asked.owner.person }), ctx);
	return ticks.includes("read") ? asked.owner : null;
}

/** Where `workspace` sits as `principal` sees it: its path from the top, `null` where it may not. */
async function pathAs(asked: Asking, principal: PiRoamPrincipal, workspace: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	try {
		return await asked.host.root(
			async (as) => {
				const located = (await as.get(Locate, { ...NOT_ASKED, workspace })).located.value;
				return located.kind === "ready" ? located.path : null;
			},
			ctx,
			{ principal },
		);
	} catch {
		return null;
	}
}

async function search(
	asked: Asking,
	{ query, limit = 10 }: { query: string; limit?: number },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Found> {
	const scope = asked.project === null ? "everywhere" : "project";
	if (asked.owner === null)
		return { hits: [], scope, more: false, left: "Nothing: the Pi's owner doesn't work in this session." };
	const matches = await asked.host.root(
		async (as) => (await as.get(SessionSearch, {})).search({ query, limit: CANDIDATES }, as),
		ctx,
		{ principal: asked.owner },
	);
	const readable = new Map<SessionId, boolean>();
	const hits: Found["hits"] = [];
	let more = false;
	const left = { own: 0, elsewhere: 0, unreadable: 0 };
	for (const match of matches) {
		if (match.session === asked.session) {
			left.own++;
			continue;
		}
		if (asked.project !== null && !match.place.path.some((row) => row.workspace === asked.project)) {
			left.elsewhere++;
			continue;
		}
		if (!readable.has(match.session))
			readable.set(match.session, (await readerOf(asked, match.session, ctx)) !== null);
		if (!readable.get(match.session)) {
			left.unreadable++;
			continue;
		}
		if (hits.length === limit) {
			more = true;
			break;
		}
		hits.push({
			session: match.session,
			title: match.place.title,
			place: match.place.path.map((row) => row.name).join(" / "),
			conversation: match.conversation,
			entry: match.entry,
			role: match.role,
			at: new Date(match.messageAt).toISOString().slice(0, 16).replace("T", " "),
			snippet: match.snippet,
		});
	}
	return {
		hits,
		scope,
		more,
		left: `${matches.length} matched in Pi's index; left out: ${left.own} in this session, ${left.elsewhere} in other projects, ${left.unreadable} not readable from here.`,
	};
}

async function read(
	asked: Asking,
	{
		session: other,
		conversation = "1",
		entry,
		around,
	}: { session: SessionId; conversation?: string; entry?: number; around?: number },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Read> {
	const reader = await readerOf(asked, other, ctx);
	const path = reader === null ? null : await pathAs(asked, reader, other, ctx);
	if (reader === null || path === null) throw forbidden("recall: that session can't be read from here");
	if (asked.project !== null && !path.some((row) => row.workspace === asked.project))
		throw forbidden("recall: that session is in another project");
	const items = await asked.host.root(
		async (as) => {
			const it = withTicks(
				await as.get(AgentConversation, { session: other, conversation: conversation as never }),
				"read",
			);
			if (it === undefined) throw forbidden("recall: that session can't be read from here");
			if (entry === undefined)
				return (await it.entries({ order: "descending", limit: (around ?? 10) * 3 }, as)).items;
			const side = around ?? 5;
			const before = await it.entries({ maxEntry: entry as never, order: "descending", limit: side * 3 + 1 }, as);
			const after = await it.entries({ minEntry: (entry + 1) as never, order: "ascending", limit: side * 3 }, as);
			return [...before.items, ...after.items];
		},
		ctx,
		{ principal: reader },
	);
	const said = items.flatMap((item) => saidIn(item as Recorded)).sort((a, b) => a.entry - b.entry);
	const side = around ?? (entry === undefined ? 10 : 5);
	const at = entry === undefined ? said.length : said.findIndex((one) => one.entry >= entry);
	const entries =
		entry === undefined ? said.slice(-side) : said.slice(Math.max(0, at - side), Math.max(0, at) + side + 1);
	return { session: other, title: path.at(-1)?.name ?? "", entries };
}

/** A transcript entry, as much of it as is read here. */
type Recorded = {
	id: number;
	model?: { role: string; content: string | { type: string; text?: string; name?: string }[] }[];
};

/** What one entry said: a person's or agent's words, tools by their names; nothing for results and the rest. */
function saidIn(record: Recorded): Read["entries"] {
	const message = record.model?.[0];
	if (message === undefined || (message.role !== "user" && message.role !== "assistant")) return [];
	const text =
		typeof message.content === "string"
			? message.content
			: message.content
					.map((part) =>
						part.type === "text" ? (part.text ?? "") : part.type === "toolCall" ? `[tool: ${part.name}]` : "",
					)
					.filter(Boolean)
					.join("\n");
	return text === "" ? [] : [{ entry: record.id, role: message.role, text: text.slice(0, 8000) }];
}
