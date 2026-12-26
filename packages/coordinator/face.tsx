// A thread's sign in a list: its session's creature while Studio is on, which owns it, else its status as Coding shows a
// session's (`status-mark.tsx`).

import { useComponent } from "@earendil-works/pi-roam/v1/web";
import type { SessionStatus } from "@earendil-works/pi-roam/v1/web/sessions";
import { SessionFace } from "./session-face.ts";
import { StatusMark } from "./status-mark.tsx";

const MOODS = { working: "working", unread: "wants", failed: "failed", idle: "asleep" } as const;

/** Session `session`'s sign, by its `status`; `asks`: it waits for the reader. */
export function Face({
	session,
	status,
	reason,
	asks = false,
	size = 24,
}: {
	readonly session: string;
	readonly status: SessionStatus;
	readonly reason?: string | undefined;
	readonly asks?: boolean;
	readonly size?: number;
}) {
	const Creature = useComponent(SessionFace);
	return Creature === undefined ? (
		<StatusMark reason={reason} status={status} />
	) : (
		<Creature mood={asks ? "wants" : MOODS[status]} session={session} size={size} />
	);
}
