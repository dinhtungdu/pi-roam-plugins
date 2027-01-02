// A session that grew into a coordinator: right after the make, it is moved in as the first thread, by whoever made the
// coordinator (Pi checks their rights as for its own Move), and the coordinator's chat is told where the work comes from,
// so it starts from that thread instead of nothing. Safe to repeat: `made` is retried until it succeeds.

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
	const control = await ctx.get(SessionControl, { session: own.session });
	await control.answer({}, ctx);
	await control.send(
		{
			text: refused === undefined ? grewText(from, name) : notMovedText(name, refused),
			author: { kind: "plugin", plugin: coordinatorPlugin.name, name: "Coordinator" },
			requestId: `coordinator:grew:${from}`,
			whenBusy: "followUp",
		},
		ctx,
	);
}

/** Moves `from` from `parent` into `place` as its maker; `undefined` done, else why not. */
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

/** Who acts as the maker: a person, or a session's agents through its worker. */
function principalOf(by: Source): PiRoamPrincipal | undefined {
	if (by.kind === "person") return { kind: "person", person: by.person, name: "" };
	if (by.kind === "agent") return { kind: "worker", session: by.session };
	return undefined;
}

function grewText(thread: SessionId, name: string): string {
	return (
		`This coordinator grew out of the session "${name}" (${thread}), which is now your first thread, with all of ` +
		"its history. Nothing was said here yet, so start from it: read where that work stands, its newest answers with " +
		`${toolName("answers")} and what the person asked with ${toolName("read")}. If something is unclear, ask the ` +
		`thread with ${toolName("tell")}; its answer reaches you as a report. Then tell the person in a few lines where ` +
		"the work stands and what is open, so they can go on here, and offer a goal for the Coordinator if it has none."
	);
}

function notMovedText(name: string, why: string): string {
	return (
		`This coordinator was made for the work of the session "${name}", but it couldn't be moved here: ${why}. ` +
		"Tell the person in a line, and that Move in its menu brings it in as your first thread."
	);
}
