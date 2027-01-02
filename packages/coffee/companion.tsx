// The coffee companion on the page, two ways to compare: **Ask in Pi** opens Pi's own chat of the companion's session
// (A), **Ask here** shows that same chat in a sheet over the Coffee screen (B), built from Pi's own transcript and
// composer (`v1/web/transcript`), as Pi's session view and the subagents' pane are. Either way what Tung is looking at
// goes in first as a chat note (to the people, so the agent doesn't answer it): the agent hears it with his next message.
import { Button } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, navigate, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	SessionComposer,
	type SessionComposerHandle,
	Transcript,
	TranscriptDock,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useRef, useState } from "react";
import styles from "./coffee.module.css";
import type { Held } from "./parts.tsx";

const NO_READ = [] as const;
/** The last note put in each companion's chat from this page: the same one again is left out. */
const lastNote = new Map<SessionId, string>();

/** Ask in Pi and Ask here, with `context`: what Tung is looking at, in a line or two. */
export function AskCompanion({ held, context }: { readonly held: Held; readonly context: string }) {
	const [session, setSession] = useState<SessionId>();
	const [sheet, setSheet] = useState(false);
	const [going, setGoing] = useState<"pi" | "here">();
	const action = useAction(held.plain);
	const open = async (where: "pi" | "here") => {
		let found = session;
		if (found === undefined) {
			const asked = await action.run((ctx) => held.plain.companion({}, ctx));
			found = asked.kind === "done" ? (asked.value.session as SessionId) : undefined;
		}
		if (found === undefined) return;
		setSession(found);
		setGoing(where);
		if (where === "here") setSheet(true);
	};
	return (
		<>
			<div className={styles.askRow}>
				<Button hierarchy="secondary" onClick={() => void open("here")}>
					Ask here
				</Button>
				<Button hierarchy="tertiary" onClick={() => void open("pi")}>
					Ask in Pi
				</Button>
			</div>
			<ErrorLine text={action.error} />
			{session !== undefined && going !== undefined ? (
				<Note
					context={context}
					key={`${going}-${context}`}
					onSent={() => {
						if (going === "pi") navigate(`/at/w/${session}`);
						setGoing(undefined);
					}}
					session={session}
				/>
			) : null}
			{sheet && session !== undefined ? <Sheet close={() => setSheet(false)} session={session} /> : null}
		</>
	);
}

/** Puts `context` in the companion's chat as a note to the people, once, then `onSent`. */
function Note({
	session,
	context,
	onSent,
}: {
	readonly session: SessionId;
	readonly context: string;
	readonly onSent: () => void;
}) {
	const main = useMainConversation(session);
	const feed = useHeld(
		AgentConversation,
		main.kind === "ready" ? { session, conversation: main.main } : undefined,
		NO_READ,
	);
	const sender = feed.kind === "ready" ? feed.held.can.send : undefined;
	const done = useRef(false);
	const action = useAction();
	useEffect(() => {
		if (sender === undefined || done.current) return;
		done.current = true;
		if (lastNote.get(session) === context) return onSent();
		lastNote.set(session, context);
		const parts = [`From the Coffee app, I'm looking at: ${context}`];
		void action
			.overlap((ctx) => sender.submit({ parts, whenBusy: "followUp", to: "people", requestId: uuidv7() }, ctx))
			.finally(onSent);
	}, [sender, context, onSent, action, session]);
	return null;
}

/** The companion's chat in a sheet over the screen: Pi's transcript and composer, nothing of Coffee's own. */
function Sheet({ session, close }: { readonly session: SessionId; readonly close: () => void }) {
	const main = useMainConversation(session);
	const composer = useRef<SessionComposerHandle>(null);
	const conversation = main.kind === "ready" ? main.main : undefined;
	return (
		<div className={styles.chatSheet} data-coffee-companion="">
			<div className={styles.chatHead}>
				<strong>Coffee companion</strong>
				<Button hierarchy="tertiary" onClick={close}>
					Close
				</Button>
			</div>
			<div className={styles.chatBody}>
				<Transcript
					conversation={conversation}
					onQuote={(quote) => composer.current?.quote(quote)}
					session={session}
				/>
				{conversation === undefined ? null : (
					<TranscriptDock>
						<SessionComposer conversation={conversation} key={conversation} ref={composer} session={session} />
					</TranscriptDock>
				)}
			</div>
		</div>
	);
}
