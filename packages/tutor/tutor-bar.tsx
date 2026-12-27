// The page's own bar in the Tutor app's inner screens: back to the topics, then the topic by its name.
import { IconButton, Link } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronLeftIcon,
	homePath,
	navigate,
	useLinks,
	useMessages,
	useNarrowViewport,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem, TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import { type TopicId, TopicKind, TutorApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import styles from "./tutor.module.css";

const NAME = ["name"] as const;

export function TutorBar({
	workspace = PI_WORKSPACE,
	thing,
	leads = false,
}: {
	readonly workspace?: WorkspaceId;
	/** The topic it is about; a thing of another kind has no name here. */
	readonly thing?: TopicId | undefined;
	/** Its name leads to its page. */
	readonly leads?: boolean;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const narrow = useNarrowViewport();
	const hold = useThing(TopicKind, workspace, thing, NAME);
	const name = hold.kind === "ready" ? hold.held.data.name : undefined;
	const back = (
		<IconButton
			aria-label={t("toTopics")}
			data-tutor-back=""
			hierarchy="tertiary"
			onClick={() => navigate(homePath([], TutorApp))}
		>
			<ChevronLeftIcon />
		</IconButton>
	);
	const title =
		name === undefined || thing === undefined ? null : (
			<span className={styles.barTitle} data-tutor-name="">
				{leads ? (
					<Link href={links.href({ kind: "thing", workspace, thing }, { kind: "app", app: TutorApp })}>
						{name}
					</Link>
				) : (
					name
				)}
			</span>
		);
	if (narrow)
		return (
			<>
				<TitleBarItem id={tutorPlugin.id("back")}>{back}</TitleBarItem>
				{title === null ? null : <TitleBarTitle title={title} />}
			</>
		);
	return (
		<TitleBarItem id={tutorPlugin.id("back")}>
			<div className={styles.bar}>
				{back}
				{title}
			</div>
		</TitleBarItem>
	);
}
