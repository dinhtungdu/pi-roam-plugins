// A topic: its ring, Begin or Continue, each skill with its level and next review, and the latest
// graded answers. The tutor's notes to itself (`topic.notes`) are its memory, not for the learner: they don't show.
import { Heading, Text } from "@earendil-works/elanor-react";
import { ChevronRightIcon, type ThingViewProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Answer, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { NoteLine } from "./note-line.tsx";
import { Ring } from "./ring.tsx";
import { stageOf } from "./rules.ts";
import { SkillList } from "./skill-list.tsx";
import { StudyButton } from "./study-button.tsx";
import styles from "./tutor.module.css";

export const TOPIC_READ = ["name", "topic", "log", "noteName", "noteState"] as const;

/** How many answers the page shows. */
const SHOWN = 20;

export function TopicScreen({ held, thing, workspace }: ThingViewProps<typeof TopicKind, typeof TOPIC_READ>) {
	const { t } = useMessages(messages);
	const { name, topic, log, noteName, noteState } = held.data;
	const { learn } = held.can;
	const stage = stageOf(topic);
	const latest = log.slice(-SHOWN).reverse();
	return (
		<div className={styles.page}>
			<div className={styles.top}>
				{topic.skills.length === 0 ? null : <Ring topic={topic} />}
				<div className={styles.about}>
					<Heading className={styles.topicName} level={1} size={2}>
						{name}
					</Heading>
					<span className={styles.quiet}>{stage === "new" ? t("firstOnes") : t(`stage_${stage}`)}</span>
					{topic.goal !== "" && <Text>{topic.goal}</Text>}
					{learn !== undefined && (
						<StudyButton fresh={stage === "new"} learn={learn} topic={thing} workspace={workspace} />
					)}
					<NoteLine learn={learn} name={noteName} state={noteState} />
				</div>
			</div>
			{topic.skills.length === 0 ? null : <SkillList topic={topic} />}
			{latest.length > 0 && (
				<section className={styles.section}>
					<Heading level={2} size={5}>
						{t("answers")}
					</Heading>
					<ul className={styles.list}>
						{latest.map((answer) => (
							<AnswerRow key={`${answer.at}/${answer.skill}`} answer={answer} />
						))}
					</ul>
				</section>
			)}
		</div>
	);
}

/** One graded answer, folded to its question. */
function AnswerRow({ answer }: { readonly answer: Answer }) {
	const { t } = useMessages(messages);
	return (
		<li>
			<details className={styles.answer}>
				<summary>
					<ChevronRightIcon className={styles.turn} />
					<span className={styles.quiet}>
						{t(`grade_${answer.grade}`)} · {answer.skill}
						{answer.from !== answer.to && ` · ${t("moved", answer.from, answer.to)}`}
					</span>
					<span className={styles.question}>{answer.question}</span>
				</summary>
				<p className={styles.said}>{answer.answer}</p>
				<p className={`${styles.said} ${styles.quiet}`}>{answer.why}</p>
			</details>
		</li>
	);
}
