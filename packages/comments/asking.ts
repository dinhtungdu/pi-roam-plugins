// Handing a comment to an agent: in the person's own name, by the rights they have there, as a message of its conversation that says
// what the comment is on, what was said before, and how to answer.
import {
	type Ctx,
	forbidden,
	type PiRoamPrincipal,
	type SessionId,
	type ThingId,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { callerKey, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { type Anchor, CommentEntry, type Message } from "./contract.ts";
import { placeOf } from "./on-board.ts";
import { mentionsOf, wordsOf } from "./parts.ts";
import type { MessageRow, ThreadRow } from "./store.ts";
import { COMMENT, REPLY } from "./told.ts";

type Server = Ctx<PiRoamPrincipal>;
type Person = Extract<PiRoamPrincipal, { readonly kind: "person" }>;

export type Commented = {
	readonly workspace: WorkspaceId;
	readonly thing: ThingId;
	readonly kind: string;
	readonly name: string;
	readonly thread: ThreadRow;
	readonly before: readonly MessageRow[];
	readonly parts: Message["parts"];
	readonly author: InputAuthor;
	readonly id: string;
};

/** Refused for a person who may not write to that agent. */
export async function mayAsk(session: SessionId, person: Person, ctx: Server): Promise<void> {
	const access = await ctx.get(SessionAccess, { session, callerKey: callerKey(person) });
	try {
		const answer = await until(access.answer, (now) => now !== undefined, ctx);
		if (answer?.ticks.includes("send") !== true) throw forbidden("comments: you may not write to that agent");
	} finally {
		access.release();
	}
}

/** What an agent is called in a thread: Pi where the page is open in its own session, else as its session is. */
export async function nameOf(session: SessionId, here: WorkspaceId, ctx: Server): Promise<string> {
	if ((session as string) === (here as string)) return "Pi";
	const place = await ctx.get(Workspace, { workspace: session as unknown as WorkspaceId });
	const info = await until(place.info, (now) => now !== undefined, ctx);
	return info.name === "" ? "Pi" : info.name;
}

const attribute = (text: string) =>
	text
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replace(/\s+/g, " ");
const inside = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** A place as an agent reads it, with its words unless they are said apart. */
export function whereOf(anchor: Anchor, withWords = true): string {
	const spot = placeOf(anchor);
	const words = withWords && anchor.quote !== "" ? `: "${anchor.quote}"` : "";
	if (spot?.kind === "item") return `the shape with id ${spot.id} on the board (${anchor.tag})${words}`;
	if (spot?.kind === "spot") return `an empty spot of the board, at x ${spot.x}, y ${spot.y} in its units`;
	return (anchor.kind === "words" ? "the marked words" : `a part of the page (${anchor.tag})`) + words;
}

/** What the agent reads of the comment. */
export function toldOf({ workspace, thing, kind, name, thread, before, parts }: Commented): string {
	const { anchor } = thread;
	return [
		`<comment thread="${thread.id}" on="${attribute(name)}" kind="${attribute(kind)}" workspace="${workspace}" thing="${thing}">`,
		`<place what="${attribute(whereOf(anchor, false))}" under="${attribute(anchor.section)}" before="${attribute(anchor.before)}" after="${attribute(anchor.after)}">${inside(anchor.quote)}</place>`,
		...(before.length === 0
			? []
			: [
					"<earlier>",
					...before
						.slice(-20)
						.map((one) => `${"name" in one.author ? one.author.name : ""}: ${inside(wordsOf(one.parts))}`),
					"</earlier>",
				]),
		`<says>${inside(wordsOf(parts))}</says>`,
		...mentionsOf(parts).map(
			({ type, subject, label }) =>
				`<mentioned label="${attribute(label)}" type="${attribute(type)}">${inside(JSON.stringify(subject))}</mentioned>`,
		),
		"</comment>",
		`A comment left on the page, not in this chat. Answer it with ${REPLY} (thread "${thread.id}"): that is what they read beside the page. Short, in plain words. If it asks for a change to the page and you may make it, make it first, then say what changed. If it asks for a review, leave your remarks with ${COMMENT} and answer here in one line. End your turn here with one short line at most.`,
	].join("\n");
}

export async function deliver(session: SessionId, about: Commented, ctx: Server): Promise<void> {
	const { thread, thing, name, parts, author, id, kind } = about;
	await (await ctx.get(SessionControl, { session })).send(
		{
			text: toldOf(about),
			author,
			entry: {
				kind: CommentEntry.kind,
				data: { thread: thread.id, thing, name, mention: kind, quote: thread.anchor.quote, text: wordsOf(parts) },
			},
			requestId: `comments:${id}`,
			whenBusy: "followUp",
		},
		ctx,
	);
}
