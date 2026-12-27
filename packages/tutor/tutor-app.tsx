// The Tutor app, for a tab or a launcher to open: the person's tutor workspace with its topics, or the button that makes one. A topic
// opened in it shows its page, or its lesson; anything else its own view.
import { Button, Text } from "@earendil-works/elanor-react";
import { compareNames, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type AppProps,
	ErrorLine,
	HostedView,
	type OnPiece,
	useAction,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type TopicId, TutorSpace } from "./contract.ts";
import { Lesson, LessonChat } from "./lesson.tsx";
import { messages } from "./messages.ts";
import { PageHead } from "./page-head.tsx";
import { TopicsScreen } from "./topics-screen.tsx";
import styles from "./tutor.module.css";
import { TutorBar } from "./tutor-bar.tsx";
import type { TutorPiece } from "./tutor-route.ts";

const CHILDREN = ["children"] as const;

export function TutorAppView({ focus, path, route }: AppProps<TutorPiece>) {
	const place = path.at(-1);
	const target = focus ?? (place === undefined ? null : ({ kind: "workspace", workspace: place.workspace } as const));
	if (target === null) return <TutorHome />;
	const onPiece: OnPiece = (piece, how) =>
		how === "push" ? route.go(route.value, piece) : route.replace(route.value, piece);
	if (route.value.kind === "lesson" && target.kind === "thing") {
		const { session } = route.value;
		return (
			<Lesson
				key={session}
				onPiece={onPiece}
				piece={route.inner}
				session={session}
				// The address names a topic; a thing of another kind isn't let in as one.
				thing={target.thing as TopicId}
				workspace={target.workspace}
			/>
		);
	}
	// The tutor workspace itself: the topics, as at home.
	if (target.kind === "workspace" && place?.kind === TutorSpace.name)
		return <TopicsScreen workspace={target.workspace} />;
	// A lesson opened by a link to its session.
	const session = target.kind === "workspace" && place?.kind === SessionWorkspace.name ? target.workspace : undefined;
	return (
		<div className={styles.app}>
			{target.kind === "thing" ? (
				<TutorBar thing={target.thing as TopicId} workspace={target.workspace} />
			) : (
				<TutorBar />
			)}
			{session === undefined ? (
				<HostedView onPiece={onPiece} piece={route.inner} target={target} />
			) : (
				<LessonChat onPiece={onPiece} piece={route.inner} session={session} />
			)}
		</div>
	);
}

function TutorHome() {
	const { t } = useMessages(messages);
	const pi = useWorkspace(PI_WORKSPACE, CHILDREN);
	const action = useAction();
	if (pi.kind === "loading") return null;
	if (pi.kind === "failed") return <ErrorLine text={pi.error} />;
	if (pi.kind === "unavailable") return <Text>{t("unavailable")}</Text>;
	const [space] = pi.held.data.children.rows
		.filter((row) => row.kind === TutorSpace.name && row.presence.kind === "present")
		.sort(compareNames);
	if (space !== undefined) return <TopicsScreen workspace={space.workspace} />;
	const { make } = pi.held.can;
	return (
		<div className={styles.page}>
			<PageHead name={t("app")} />
			<Text>{t("setUpWhy")}</Text>
			{make !== undefined && (
				<div>
					<Button
						hierarchy="primary"
						onClick={() =>
							action.run((ctx) =>
								make.makeWorkspace({ kind: TutorSpace.name, name: t("space"), input: {} }, ctx),
							)
						}
						pending={action.pending}
					>
						{t("setUp")}
					</Button>
				</div>
			)}
			<ErrorLine text={action.error} />
		</div>
	);
}
