// What a thread asks the reader, in the coordinator's chat: Pi's own card for it, with its answers, over the message box,
// the longest waiting first and one at a time. `AskedInChat` stands in every message box, as Pi gives a plugin no place
// over one; it draws only where the chat says what is asked (`ChatAsks`).

import type { RequestView, SessionId } from "@earendil-works/pi-roam/v1";
import { createPortal, RequestCard, useLinks } from "@earendil-works/pi-roam/v1/web";
import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import styles from "./app.module.css";
import { Face } from "./face.tsx";

/** What the chat asks: the question, and the thread that asks. */
export type ChatAsk = {
	readonly request: RequestView;
	readonly thread: { readonly session: SessionId; readonly name: string };
};

export const ChatAsks = createContext<ChatAsk | undefined>(undefined);

export function AskedInChat() {
	const ask = useContext(ChatAsks);
	return ask === undefined ? null : <Asked {...ask} />;
}

function Asked({ request, thread }: ChatAsk) {
	const links = useLinks();
	const mark = useRef<HTMLSpanElement>(null);
	const [place, setPlace] = useState<HTMLElement>();
	useLayoutEffect(() => {
		const foot = mark.current?.closest<HTMLElement>("[data-main-foot]");
		if (!foot) return;
		const made = document.createElement("div");
		// Studio's mark for what stands over a phone's row of buttons (its README).
		made.dataset.studioRests = "line";
		foot.prepend(made);
		setPlace(made);
		return () => made.remove();
	}, []);
	return (
		<>
			<span hidden ref={mark} />
			{place === undefined
				? null
				: createPortal(
						<div className={styles.asked} data-coordinator-chat-asks={request.request}>
							<a className={styles.asker} href={links.href({ kind: "workspace", workspace: thread.session })}>
								<Face asks session={thread.session} size={16} status="idle" />
								<span>{thread.name}</span>
							</a>
							<Card request={request} />
						</div>,
						place,
					)}
		</>
	);
}

/** Pi's card of `request`, whose form answers it in place; one with no place in its thread's transcript yet is its words. */
export function Card({ request }: { readonly request: RequestView }) {
	const from = request.conversation;
	if (from?.entry === undefined) return <p className={styles.words}>{request.description}</p>;
	return (
		<div className={styles.card} data-coordinator-request={request.request} data-studio-asks="">
			<RequestCard
				at={{ session: from.session, conversation: from.key, entry: from.entry }}
				request={request.request}
			/>
		</div>
	);
}
