// Who wrote: a person by their letter, an agent by its session's face, as everywhere in Pi: a creature, or an assistant's own.
import { PersonIcon, PiMark, useComponent } from "@earendil-works/pi-roam/v1/web";
import { PersonInitial } from "@earendil-works/pi-roam/v1/web/chrome";
import styles from "./comments.module.css";
import type { Message } from "./contract.ts";
import { SessionFace } from "./session-face.ts";

/** A creature is all body: as large as a letter's circle it would shout beside one. */
const SIZE = 16;

export function AgentFace({ session, working }: { readonly session: string; readonly working: boolean }) {
	const Creature = useComponent(SessionFace);
	return (
		<span className={styles.face}>
			{Creature === undefined ? (
				<PiMark size={SIZE} />
			) : (
				<Creature mood={working ? "working" : "asleep"} session={session} size={SIZE} />
			)}
		</span>
	);
}

export function AuthorFace({ author }: { readonly author: Message["author"] }) {
	if (author.kind === "agent") return <AgentFace session={author.session} working={false} />;
	return (
		<span className={styles.face}>
			{author.name === "" ? <PersonIcon /> : <PersonInitial name={author.name} size="small" />}
		</span>
	);
}
