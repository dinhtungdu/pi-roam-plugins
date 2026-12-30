// A topic's lesson: the session of today, or a new one. One at a time per topic, so two devices share it.
import {
	type Ctx,
	type FacetHost,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { StudyEntry, TopicId } from "./contract.ts";
import { NoteStore } from "./note-store.ts";
import { tutorPlugin } from "./plugin.ts";
import { isLive, makeSession, tell } from "./session.ts";
import { TAUGHT_SINCE } from "./teaching.ts";
import { TopicValue } from "./topic-value.ts";

/** How long a lesson stays the one Continue opens: later, a new one starts with a fresh context. */
const SITTING = 6 * 3_600_000;

const Open = obj({ workspace: WorkspaceId, person: PersonId, name: str() });

export const Sitting = tutorPlugin.local("sitting", {
	version: 1,
	params: { topic: TopicId },
	members: {
		open: method(Open, WorkspaceId),
	},
});

export function serveSitting(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Sitting, ({ topic }, self) => {
		const stored = TopicValue.at(self, topic);
		const runtime = self.registry(ServerRuntime);
		let last: Promise<unknown> = Promise.resolve();
		return {
			open: (args, ctx) => {
				const run = last.then(() => open(args, ctx));
				last = run.catch(() => undefined);
				return run;
			},
		};

		async function open({ workspace, person, name }: Static<typeof Open>, ctx: Ctx<PiRoamPrincipal>) {
			const { session, studiedAt } = stored.value.value;
			// An answer given in the note since then: that lesson doesn't know of it, a new one reads it first.
			const store = await ctx.get(NoteStore, {});
			const answeredAt = (await store.keeping.one.page({ topic }, 1, ctx)).items[0]?.answeredAt ?? 0;
			const fresh = Date.now() - studiedAt < SITTING && answeredAt <= studiedAt && studiedAt >= TAUGHT_SINCE;
			if (session !== null && fresh && (await isLive(session, ctx))) return session;
			const topicName = (await (await ctx.get(Things, {})).nameOf({ thing: topic }, ctx)) ?? "Topic";
			const made = await makeSession({ topic, workspace, name: topicName, person }, ctx);
			const said = {
				text: `Let's study "${topicName}" (topic: ${topic}).`,
				entry: { kind: StudyEntry.kind, data: { name: topicName } },
				id: `${topic}:${made}`,
			};
			await tell(runtime.value.host, made, { kind: "person", person, name }, said, ctx);
			// Kept only once its first message is in: a start that failed is started again, never reopened empty.
			await stored.update((now) => ({ ...now, session: made, studiedAt: Date.now() }), ctx);
			return made;
		}
	});
}
