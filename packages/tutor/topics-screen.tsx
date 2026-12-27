// A tutor workspace's topics, a row each, the last studied first, and the sheet that adds one.
import { Button, Heading, Input, Text, TextArea } from "@earendil-works/elanor-react";
import { mayMake, type SelectionRow, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ErrorLine,
	NeurologyIcon,
	RowList,
	SheetFrame,
	SwitchRow,
	useAction,
	useLinks,
	useMakeIn,
	useMessages,
	useSelection,
	useSheet,
	useThing,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useMemo, useRef, useState } from "react";
import { AllTopics, type TopicId, TopicKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { tutorPlugin } from "./plugin.ts";
import { dueSkills, progressOf, stageOf } from "./rules.ts";
import styles from "./tutor.module.css";

const MAKES = ["makes"] as const;
const TOPIC = ["topic"] as const;
const SCREEN = tutorPlugin.id("topics");

export function TopicsScreen({ workspace }: Pick<WorkspaceViewProps, "workspace">) {
	const { t } = useMessages(messages);
	const topics = useSelection(
		AllTopics,
		useMemo(() => ({ workspace, screen: SCREEN }), [workspace]),
	);
	const place = useWorkspace(workspace, MAKES);
	return (
		<div className={styles.page}>
			<header className={styles.head}>
				<Heading level={1} size={2}>
					{t("app")}
				</Heading>
				{place.kind === "ready" && mayMake(place.held.data.makes, TopicKind) && <NewTopic workspace={workspace} />}
			</header>
			{topics.kind === "loading" ? null : topics.kind === "failed" ? (
				<ErrorLine text={topics.error} />
			) : topics.kind === "unavailable" ? (
				<Text>{t("unavailable")}</Text>
			) : topics.rows.length === 0 ? (
				<Text>{t("noTopics")}</Text>
			) : (
				<ul className={styles.rows}>
					{topics.rows.map((row) => (
						<TopicRow key={row.row} row={row} workspace={workspace} />
					))}
				</ul>
			)}
		</div>
	);
}

/** One topic: all of the row opens its page, which has Begin or Continue. */
function TopicRow({ row, workspace }: { readonly row: SelectionRow<ThingId>; readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	// The list asked for topics only.
	const hold = useThing(TopicKind, workspace, row.row as TopicId, TOPIC);
	const href = links.href({ kind: "thing", workspace, thing: row.row });
	if (hold.kind === "failed")
		return (
			<li>
				<ErrorLine text={hold.error} />
			</li>
		);
	if (hold.kind !== "ready") return <li className={styles.row}>{row.name}</li>;
	const { topic } = hold.held.data;
	const due = dueSkills(topic, Date.now()).length;
	const stage = stageOf(topic);
	const progress = progressOf(topic);
	return (
		<li className={styles.row} data-tutor-topic={row.row}>
			<span aria-hidden="true" className={styles.sign}>
				<NeurologyIcon />
			</span>
			<div className={styles.words}>
				<a className={styles.name} href={href}>
					{row.name}
				</a>
				{stage === "new" ? null : (
					<span className={styles.quiet}>
						{t(`stage_${stage}`)}
						{progress > 0 && ` · ${progress}%`}
						{due > 0 && ` · ${t("due", due)}`}
					</span>
				)}
			</div>
			<TimeAgo at={row.touchedAt} className={styles.time} />
		</li>
	);
}

function NewTopic({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	return (
		<>
			<Button hierarchy="primary" onClick={() => sheet.open("new-topic")}>
				<AddIcon />
				{t("newTopic")}
			</Button>
			{sheet.isOpen("new-topic") && (
				<SheetFrame onClose={() => sheet.close()} title={t("newTopic")}>
					<NewTopicForm close={sheet.close} workspace={workspace} />
				</SheetFrame>
			)}
		</>
	);
}

/** The sheet's form, one per opening. The topic opens on its own page, where Begin starts the first session. */
function NewTopicForm({ workspace, close }: { readonly workspace: WorkspaceId; readonly close: () => void }) {
	const { t } = useMessages(messages);
	const makeIn = useMakeIn();
	const links = useLinks();
	const action = useAction();
	const [name, setName] = useState("");
	const [goal, setGoal] = useState("");
	const [full, setFull] = useState(false);
	// A make that answers after the sheet closed still counts, but moves nothing.
	const shown = useRef(false);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	const make = async () => {
		const made = await action.run((ctx) =>
			makeIn(workspace, TopicKind, { name: name.trim(), input: { goal: goal.trim(), full } }, ctx),
		);
		if (made.kind !== "done" || !shown.current) return;
		links.open({ kind: "thing", workspace, thing: made.value.thing });
		close();
	};
	return (
		<div className={styles.form}>
			<Input
				aria-label={t("name")}
				autoFocus
				disabled={action.pending}
				maxLength={200}
				onChange={(event) => setName(event.currentTarget.value)}
				placeholder={t("name")}
				value={name}
			/>
			<TextArea
				aria-label={t("goal")}
				disabled={action.pending}
				maxLength={2_000}
				onChange={(event) => setGoal(event.currentTarget.value)}
				placeholder={t("goal")}
				rows={3}
				value={goal}
			/>
			<RowList>
				<SwitchRow checked={full} label={t("full")} onChange={setFull} />
			</RowList>
			<Button
				data-studio-ends=""
				disabled={name.trim() === ""}
				hierarchy="primary"
				onClick={make}
				pending={action.pending}
			>
				{t("start")}
			</Button>
			<ErrorLine text={action.error} />
		</div>
	);
}
