// A session that grew into a coordinator: right after the make, it is moved in as the first thread and shared there where
// it was Private (the coordinator hears nothing of a Private thread), both by whoever made the coordinator, as Pi checks
// them. The coordinator's chat is told where the work comes from, and the thread, which knows it all, is asked for a
// handover, whose answer reaches the chat as its report. Safe to repeat: `made` is retried until it succeeds, and each
// message has its own request id.

import {
	BACKGROUND_CONTEXT,
	type Ctx,
	contribute,
	type FacetHost,
	forbidden,
	type Host,
	isChordError,
	type PiRoamPrincipal,
	type SessionId,
	type Source,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { coordinatorPlugin } from "./plugin.ts";
import { type Known, ownOf, placed } from "./standing.ts";
import { toolName } from "./tool-names.ts";

let runtime: { readonly value: { readonly host: Pick<Host<PiRoamPrincipal>, "root"> } } | undefined;

/** Keeps the server's runtime at hand, to act as the maker. */
export function serveGrow(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, coordinatorPlugin.id("grow"), (self) => {
		runtime = self.registry(ServerRuntime);
	});
}

/** Moves `from` into `place` as `by`, where it isn't yet, and tells the coordinator once. */
export async function grow(
	known: Known,
	{ place, from, by }: { readonly place: WorkspaceId; readonly from: SessionId; readonly by: Source },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const own = await ownOf(known, ctx);
	if (own.session === "") throw new Error("coordinator: its own session isn't made yet");
	const at = await placed(from, ctx);
	let refused: string | undefined;
	if (at === undefined) refused = "it is gone, or hidden from the coordinator";
	else if (at.parent !== place) refused = await moved(from, at.parent, place, by);
	const name = at?.name ?? "the session";
	const hidden = refused === undefined ? await stillPrivate(from, by) : undefined;
	const control = await ctx.get(SessionControl, { session: own.session });
	await control.answer({}, ctx);
	await control.send(
		{
			text: refused === undefined ? grewText(from, name, hidden) : notMovedText(name, refused),
			author: { kind: "plugin", plugin: coordinatorPlugin.name, name: "Coordinator" },
			requestId: `coordinator:grew:${from}`,
			whenBusy: "followUp",
		},
		ctx,
	);
	if (refused !== undefined) return;
	const thread = await ctx.get(SessionControl, { session: from });
	await thread.send(
		{
			text: HANDOVER,
			author: { kind: "agent", session: own.session, name: "Coordinator" },
			requestId: `coordinator:handover:${from}`,
			whenBusy: "followUp",
		},
		ctx,
	);
}

/** What the thread is asked for: all the coordinator needs to go on without its chat. */
const HANDOVER =
	"This session's work has grown into a coordinator, and this session is now its first thread. Write the " +
	"coordinator a handover it can work from without this chat: what works, what is open, the decisions made and why, " +
	"and how to work on it (the rules, the tests, where the files and logs are, the sources). Complete and plain, in " +
	"one answer; it reaches the coordinator as your report. Then go on as before when given work.";

/** Moves `from` from `parent` into `place` as the person who made the coordinator; `undefined` done, else why not. */
async function moved(
	from: SessionId,
	parent: WorkspaceId | null,
	place: WorkspaceId,
	by: Source,
): Promise<string | undefined> {
	const principal = principalOf(by);
	if (principal === undefined || parent === null) return "nobody who may move it made the coordinator";
	const host = runtime?.value.host;
	if (host === undefined) throw new Error("coordinator: the server isn't ready yet");
	try {
		await host.root(
			async (ctx: Ctx<PiRoamPrincipal>) => {
				const move = withTicks(await ctx.get(Workspace, { workspace: parent }), "move");
				if (move === undefined) throw forbidden("you may not move sessions out of the place it is in");
				await move.moveWorkspace({ workspace: from, to: place }, ctx);
			},
			BACKGROUND_CONTEXT,
			{ principal },
		);
		return undefined;
	} catch (error) {
		if (isChordError(error, "forbidden") || isChordError(error, "invalid"))
			return error instanceof Error ? error.message : String(error);
		throw error;
	}
}

/**
 * Shares the session with the place it is in now, where it is Private, as its maker: the coordinator hears nothing of a
 * Private thread. `undefined` when shared, else why it stays Private (as Pi says it: a session whose agents have a role
 * outside it stays Private; Share is Admin's).
 */
async function stillPrivate(session: SessionId, by: Source): Promise<string | undefined> {
	const principal = principalOf(by);
	const host = runtime?.value.host;
	if (host === undefined) throw new Error("coordinator: the server isn't ready yet");
	if (principal === undefined) return "nobody who may share it made the coordinator";
	try {
		await host.root(
			async (ctx: Ctx<PiRoamPrincipal>) => {
				const held = await ctx.get(Workspace, { workspace: session });
				const info = held.info.value;
				if (!info.present || !info.private) return;
				const share = withTicks(held, "share");
				if (share === undefined) throw forbidden("you may not share it");
				await share.setPrivate({ private: false }, ctx);
			},
			BACKGROUND_CONTEXT,
			{ principal },
		);
		return undefined;
	} catch (error) {
		if (isChordError(error, "forbidden") || isChordError(error, "invalid"))
			return error instanceof Error ? error.message : String(error);
		throw error;
	}
}

/** Who acts as the maker: a person. (An agent asks one to make it: `GrowRequest`.) */
function principalOf(by: Source): PiRoamPrincipal | undefined {
	return by.kind === "person" ? { kind: "person", person: by.person, name: "" } : undefined;
}

function grewText(thread: SessionId, name: string, hidden: string | undefined): string {
	const shared =
		hidden === undefined
			? ""
			: ` It is still Private (${hidden}), so you hear nothing of it yet: its handover waits until someone shares it. ` +
				"Ask the person first, in a line, to share it with Share in its menu.";
	return (
		`This coordinator grew out of the session "${name}" (${thread}), which is now your first thread, with all of ` +
		"its history. It was asked to write you a handover (what works, what is open, how to work on it), which arrives " +
		"here as its report. Say in one line that you asked it, and end your turn. When the report comes, tell the " +
		"person in a few lines where the work stands and what is open, so they go on here, and offer a goal for the " +
		`Coordinator if it has none. For more, ask the thread with ${toolName("tell")}, or read it with ` +
		`${toolName("answers")} and ${toolName("read")}.${shared}`
	);
}

function notMovedText(name: string, why: string): string {
	return (
		`This coordinator was made for the work of the session "${name}", but it couldn't be moved here: ${why}. ` +
		"Tell the person in a line, and that Move in its menu brings it in as your first thread."
	);
}
