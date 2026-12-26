// A thread's status mark while Studio is off, as Coding shows a session's: the comet while its agent works, else the sessions' own mark.

import { messages as sessionsMessages } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { SessionMark, type SessionStatus } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./app.module.css";

/** Status `status`'s mark; a failed one named by its `reason`. */
export function StatusMark({
	status,
	reason,
}: {
	readonly status: SessionStatus;
	readonly reason: string | undefined;
}) {
	const { t } = useMessages(sessionsMessages);
	if (status !== "working") return <SessionMark reason={reason} status={status} />;
	// The comet is decorative: its name says the state, in the sessions' words and with their hook.
	return (
		<span aria-label={t("markWorking")} className={styles.working} data-session-mark="working" role="img">
			<WorkingMark working />
		</span>
	);
}
