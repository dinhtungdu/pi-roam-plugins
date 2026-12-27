// A topic: the way through its skills (`skill-path.tsx`), open where the learner is, with Continue there; before its first
// questions what comes, and Begin. The tutor's notes to itself (`topic.notes`) are its memory, not for the learner: they
// don't show.
import { Heading, Text } from "@earendil-works/elanor-react";
import { type ThingViewProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { NoteLine } from "./note-line.tsx";
import { dueSkills } from "./rules.ts";
import { SkillPath } from "./skill-path.tsx";
import { StudyButton } from "./study-button.tsx";
import styles from "./tutor.module.css";

export const TOPIC_READ = ["name", "topic", "log", "noteName", "noteState"] as const;

export function TopicScreen({ held, thing, workspace }: ThingViewProps<typeof TopicKind, typeof TOPIC_READ>) {
	const { t } = useMessages(messages);
	const { name, topic, log, noteName, noteState } = held.data;
	const { learn } = held.can;
	const fresh = topic.skills.length === 0;
	const due = dueSkills(topic, Date.now()).length;
	const study =
		learn === undefined ? null : <StudyButton fresh={fresh} learn={learn} topic={thing} workspace={workspace} />;
	return (
		<div className={styles.page}>
			<Heading className={styles.topicName} level={1} size={2}>
				{name}
			</Heading>
			{topic.goal !== "" && <Text className={styles.goal}>{topic.goal}</Text>}
			{fresh ? (
				<div className={styles.fresh}>
					<span className={styles.quiet}>{t("firstOnes")}</span>
					{study}
				</div>
			) : (
				<SkillPath log={log} topic={topic}>
					<div className={styles.study}>
						{study}
						{due > 0 && study !== null ? <span className={styles.quiet}>{t("startsWith", due)}</span> : null}
					</div>
				</SkillPath>
			)}
			<NoteLine learn={learn} name={noteName} state={noteState} />
		</div>
	);
}
