// The proof inside a conversation: what an agent proposed, with its buttons, and what Pi said to it for a goal in few
// words.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ChevronRightIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type EntryRendererProps,
	type ItemCall,
	type Label,
	type ToolCard,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import styles from "./checks.module.css";
import { type Said, SessionChecks, type Tried } from "./contract.ts";
import { ChecksPane } from "./mark.tsx";
import { messages } from "./messages.ts";
import { useRest } from "./proof.tsx";
import { Proposal } from "./setup.tsx";
import { Sign } from "./standing.tsx";

type Verb = `card${"Proposed" | "Proposing" | "Ran" | "Running" | "Said" | "Saying" | "Proved" | "Proving"}`;
const label = (verb: Verb): Label => ({
	kind: "agent",
	verb: messages.message(verb),
});

export const proposeCard: ToolCard = {
	describe: () => label("cardProposed"),
	running: () => label("cardProposing"),
	standalone: true,
	item: Proposed,
};

export const runCard: ToolCard = {
	describe: () => label("cardRan"),
	running: () => label("cardRunning"),
};

export const pointsCard: ToolCard = { describe: () => label("cardSaid"), running: () => label("cardSaying") };
export const proveCard: ToolCard = { describe: () => label("cardProved"), running: () => label("cardProving") };

function Proposed({ call }: { readonly call: ItemCall }) {
	return <Pending session={call.session} />;
}

const NOW = ["now"] as const;

/** What waits for a yes, wherever in the conversation it was proposed; once it is decided, what is in force. */
function Pending({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(SessionChecks, { session }, NOW);
	if (hold.kind !== "ready") return null;
	const { commands, proposed } = hold.held.data.now;
	if (proposed !== null)
		return (
			<div className={styles.here}>
				<Proposal checks={hold.held.plain} commands={commands} proposed={proposed} />
			</div>
		);
	return (
		<p className={styles.settled} data-tung-checks-settled="">
			{commands.length === 0 ? t("settledNone") : `${t("settled")}: ${commands.join(", ")}`}
		</p>
	);
}

/** Pi's words for a goal: what the person wants, or which try begins. What the checks said is in the pane. */
export function SaidHere({ entry }: EntryRendererProps<Said>) {
	const { t } = useMessages(messages);
	const { kind, text, round, of } = entry.data;
	return (
		<div className={styles.said} data-tung-said={kind}>
			{kind === "aim" ? (
				<>
					<span className={styles.hint}>{t("saidGoal")}</span>
					<p className={styles.wish}>{text}</p>
				</>
			) : (
				t("saidAgain", round, of)
			)}
		</div>
	);
}

/** How the points stood once another agent had tried them: one line, a press for all of it. */
export function TriedHere({ entry }: EntryRendererProps<Tried>) {
	const { t } = useMessages(messages);
	const rest = useRest();
	const side = useSessionSide();
	const { all, proven, failed, unchecked, then, besides } = entry.data;
	const more = rest({ all, proven, failed, unchecked, stale: 0, untried: 0 });
	const words =
		then === "again"
			? t("wentAgain", failed, all)
			: then === "over"
				? t("wentOver", failed, all)
				: [t("head", proven, all), more].filter((part) => part !== "").join(", ");
	const sign = then !== "done" ? "failed" : proven === all ? "proven" : "unchecked";
	const line = (
		<button
			className={styles.went}
			data-tung-tried-line={then}
			disabled={side === undefined}
			onClick={() => side?.open(ChecksPane)}
			type="button"
		>
			<Sign of={sign} />
			<span>{words}</span>
			<ChevronRightIcon />
		</button>
	);
	return besides === undefined ? (
		line
	) : (
		<div data-tung-tried-besides="">
			{line}
			<p className={styles.besides}>{besides}</p>
		</div>
	);
}
