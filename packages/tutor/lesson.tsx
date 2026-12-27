// A lesson: the study session's chat (Pi's own session view) with the topic's skill map beside it, or behind a button
// on a phone.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionView } from "@earendil-works/pi-roam/v1/transcript";
import {
	ErrorLine,
	HostedView,
	type OnPiece,
	SheetFrame,
	useMessages,
	useNarrowViewport,
	useSheet,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type FromNote, type StudyStart, type TopicId, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import { Ring } from "./ring.tsx";
import { SkillList } from "./skill-list.tsx";
import styles from "./tutor.module.css";
import { TutorBar } from "./tutor-bar.tsx";

const TOPIC = ["topic"] as const;

/** Session `session`'s chat, filling its place. */
export function LessonChat({
	session,
	piece,
	onPiece,
}: {
	readonly session: WorkspaceId;
	readonly piece: readonly string[];
	readonly onPiece: OnPiece;
}) {
	return (
		<div className={styles.chat} data-tutor-lesson={session}>
			<HostedView
				onPiece={onPiece}
				piece={piece}
				target={{ kind: "workspace", workspace: session }}
				view={SessionView}
			/>
		</div>
	);
}

export function Lesson({
	workspace,
	thing,
	session,
	piece,
	onPiece,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: TopicId;
	readonly session: WorkspaceId;
	readonly piece: readonly string[];
	readonly onPiece: OnPiece;
}) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	return (
		<div className={styles.app}>
			<TutorBar leads thing={thing} workspace={workspace} />
			{narrow && <ShowSkills onShow={() => sheet.open("skills")} thing={thing} workspace={workspace} />}
			<div className={styles.lesson}>
				<LessonChat onPiece={onPiece} piece={piece} session={session} />
				{!narrow && (
					<aside aria-label={t("showSkills")} className={styles.map}>
						<SkillMap thing={thing} workspace={workspace} />
					</aside>
				)}
			</div>
			{narrow && sheet.isOpen("skills") && (
				<SheetFrame onClose={() => sheet.close()} title={t("showSkills")}>
					<div className={styles.map}>
						<SkillMap thing={thing} workspace={workspace} />
					</div>
				</SheetFrame>
			)}
		</div>
	);
}

/** The way to the skills on a phone, at the end of its bar, once there are any. */
function ShowSkills({
	workspace,
	thing,
	onShow,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: TopicId;
	readonly onShow: () => void;
}) {
	const { t } = useMessages(messages);
	const hold = useThing(TopicKind, workspace, thing, TOPIC);
	if (hold.kind !== "ready" || hold.held.data.topic.skills.length === 0) return null;
	return (
		<TitleBarItem id={tutorPlugin.id("page-act")}>
			<Button className={styles.barAct} hierarchy="tertiary" onClick={onShow}>
				{t("showSkills")}
			</Button>
		</TitleBarItem>
	);
}

/** The topic's ring and skills, live, nothing before there are any: held here, so an answer recorded redraws this alone, not the chat's frame. */
function SkillMap({ workspace, thing }: { readonly workspace: WorkspaceId; readonly thing: TopicId }) {
	const hold = useThing(TopicKind, workspace, thing, TOPIC);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return null;
	const { topic } = hold.held.data;
	return topic.skills.length === 0 ? null : (
		<>
			<Ring topic={topic} />
			<SkillList topic={topic} />
		</>
	);
}

/** The learner's first message, in the transcript's bubble. */
export function StudyStarted({ entry }: EntryRendererProps<StudyStart>) {
	const { t } = useMessages(messages);
	return <p className={styles.started}>{t("letsStudy", entry.data.name)}</p>;
}

/** What came from the learner's notes: an answer written there, or the ask to keep the topic in them. */
export function SaidFromNote({ entry }: EntryRendererProps<FromNote>) {
	const { t } = useMessages(messages);
	const { answer } = entry.data;
	if (answer === null) return <p className={styles.started}>{t("askedToKeep")}</p>;
	return (
		<div data-tutor-from-note>
			<span className={styles.quiet}>{t("answeredInNote")}</span>
			<p className={styles.said}>{answer}</p>
		</div>
	);
}
