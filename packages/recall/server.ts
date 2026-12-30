// Answers a session's agents with what was said in other sessions. Pi's own message index finds it (`SessionSearch`, which
// only a person may ask, so it is asked as the Pi's owner), then every hit is judged as the asking agent: a session its
// agents can't read, or one outside their project, is left out. A session in no project (Alfred's, at the top) looks
// everywhere it may read. Reading goes through the other session's own conversation, as the asking agent, so Pi checks it.

import type { Host as ChordHost } from "@earendil-works/chord";
import {
	allow,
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
const seen: string[] = [];
/** How many of the index's hits are judged before giving up on more. */
const CANDIDATES = 100;

export default defineFacet((host) => {
	host.serve(
		Recall,
		(_params, _principal, { session }, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				search: (args, ctx) => search(runtime.value.host, session, args, ctx),
				read: (args, ctx) => read(runtime.value.host, session, args, ctx),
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

/** What `fn` gets, asked as session `session`'s agents. */
const asAgents = <T>(
	host: Host,
	session: SessionId,
	ctx: Ctx<PiRoamPrincipal>,
	fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
) => host.root(fn, ctx, { principal: { kind: "worker", session } });

/** Where `workspace` sits as `session`'s agents see it: its path from the top, or `null` where they may not see it. */
async function pathOf(host: Host, session: SessionId, workspace: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	try {
		return await asAgents(host, session, ctx, async (as) => {
			const located = (await as.get(Locate, { ...NOT_ASKED, workspace })).located.value;
			return located.kind === "ready" ? located.path : null;
		});
	} catch {
		return null;
	}
}

/** The project `session` is in, `null` for none (then its agents look everywhere). */
async function projectOf(host: Host, session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const path = await pathOf(host, session, session, ctx);
	return path?.findLast((row) => row.kind === PROJECT)?.workspace ?? null;
}

/** Whether `session`'s agents may read `other`: asked as the server, as Pi lets a worker ask only of its own session. */
function mayRead(host: Host, session: SessionId, other: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	return host.root((server) => accessOf(session, other, server), ctx);
}

async function accessOf(session: SessionId, other: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const access = await ctx.get(SessionAccess, {
		session: other,
		callerKey: callerKeyOf({ kind: "agent", session }),
	});
	try {
		const answer = access.state.value.kind === "live" ? access.answer.value : null;
		seen.push(`${access.state.value.kind}:${JSON.stringify(answer)}`);
		return answer?.ticks.includes("read") === true;
	} finally {
		access.release();
	}
}

async function search(
	host: Host,
	session: SessionId,
	{ query, limit = 10 }: { query: string; limit?: number },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Found> {
	const project = await projectOf(host, session, ctx);
	const owner = await (await ctx.get(People, {})).owner({}, ctx);
	const matches = await host.root(
		async (as) => (await as.get(SessionSearch, {})).search({ query, limit: CANDIDATES }, as),
		ctx,
		{ principal: { kind: "person", person: owner.person, name: owner.name } },
	);
	const readable = new Map<SessionId, boolean>();
	const hits: Found["hits"] = [];
	let more = false;
	const left = { own: 0, elsewhere: 0, unreadable: 0 };
	for (const match of matches) {
		if (match.session === session) {
			left.own++;
			continue;
		}
		if (project !== null && !match.place.path.some((row) => row.workspace === project)) {
			left.elsewhere++;
			continue;
		}
		if (!readable.has(match.session)) readable.set(match.session, await mayRead(host, session, match.session, ctx));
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
		scope: project === null ? "everywhere" : "project",
		more,
		left: `${matches.length} matched in Pi's index; left out: ${left.own} in this session, ${left.elsewhere} in other projects, ${left.unreadable} you may not read. ${seen.splice(0).slice(0, 3).join(" ")}`,
	};
}

async function read(
	host: Host,
	session: SessionId,
	{
		session: other,
		conversation = "1",
		entry,
		around,
	}: { session: SessionId; conversation?: string; entry?: number; around?: number },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Read> {
	const project = await projectOf(host, session, ctx);
	const path = await pathOf(host, session, other, ctx);
	if (path === null || !(await mayRead(host, session, other, ctx)))
		throw forbidden("recall: you may not read that session");
	if (project !== null && !path.some((row) => row.workspace === project))
		throw forbidden("recall: that session is in another project");
	const items = await asAgents(host, session, ctx, async (as) => {
		const it = withTicks(
			await as.get(AgentConversation, { session: other, conversation: conversation as never }),
			"read",
		);
		if (it === undefined) throw forbidden("recall: you may not read that session");
		if (entry === undefined)
			return (await it.entries({ order: "descending", limit: (around ?? 10) * 3 }, as)).items.reverse();
		const side = around ?? 5;
		const before = await it.entries({ maxEntry: entry as never, order: "descending", limit: side * 3 + 1 }, as);
		const after = await it.entries({ minEntry: (entry + 1) as never, order: "ascending", limit: side * 3 }, as);
		return [...before.items.reverse(), ...after.items];
	});
	const said = items.flatMap((item) => saidIn(item as Recorded));
	const at = entry === undefined ? said.length : said.findIndex((one) => one.entry >= entry);
	const side = around ?? (entry === undefined ? 10 : 5);
	const entries =
		entry === undefined ? said.slice(-side) : said.slice(Math.max(0, at - side), Math.max(0, at) + side + 1);
	return { session: other, title: path.at(-1)?.name ?? "", entries };
}

/** A transcript entry, as much of it as is read here. */
type Recorded = {
	id: number;
	kind?: string;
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
