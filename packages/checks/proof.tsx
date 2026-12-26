// The points at the top of the pane: one line how they stand and what can be done, then each as a row that opens to its last
// try, step by step, with what there is to look at and what was read underneath.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	ExpandMoreIcon,
	useAction,
	useLinks,
	useMessages,
	useMessageText,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo, useState } from "react";
import styles from "./checks.module.css";
import type { Now, Point, Seen, Step, Tally, Try } from "./contract.ts";
import { Output } from "./excerpt.tsx";
import { Gallery, type Shot, type Words } from "./gallery.tsx";
import { messages } from "./messages.ts";
import { verdictOf, wholeOf } from "./points.ts";
import { tells } from "./rules.ts";
import type { Checks } from "./setup.tsx";
import { Sign } from "./standing.tsx";

/** What there is besides the proven, the worst first: "1 failed, 2 out of date". The rest wasn't tried yet. */
export function useRest(): (tally: Tally) => string {
	const { t } = useMessages(messages);
	return (tally) =>
		(["failed", "stale", "unchecked"] as const)
			.flatMap((standing) => (tally[standing] === 0 ? [] : [t("some", tally[standing], t(standing).toLowerCase())]))
			.join(", ");
}

type Part = { readonly checks: Checks; readonly now: Now };

/** What can be done about the points: have them tried, or stop that. The one button of the pane's head. */
function useProving({ checks, now: { trying, able } }: Part, word: "prove" | "proveAgain") {
	const { t } = useMessages(messages);
	const proving = useAction(checks);
	const leaving = useAction(checks);
	const button =
		trying === null ? (
			!able ? null : (
				<Button
					className={styles.press}
					data-tung-prove=""
					hierarchy="secondary"
					onClick={() => void proving.run((ctx) => checks.prove({}, ctx))}
					pending={proving.pending}
				>
					{t(word)}
				</Button>
			)
		) : (
			<Button
				className={styles.press}
				data-tung-prove-stop=""
				hierarchy="secondary"
				onClick={() => void leaving.run((ctx) => checks.leave({}, ctx))}
				pending={leaving.pending}
			>
				{t("stop")}
			</Button>
		);
	return { button, error: proving.error ?? leaving.error };
}

/** What goes on, with the way to look on, or why the last time came to nothing. */
function Going({ now: { trying, trouble } }: Pick<Part, "now">) {
	const { t } = useMessages(messages);
	const inWords = useMessageText();
	const open = useOpenConversation();
	if (trying === null)
		return trouble === null ? null : <p className={`${styles.hint} ${styles.under}`}>{inWords(trouble)}</p>;
	return (
		<p className={`${styles.hint} ${styles.under}`} data-tung-trying={trying.waits ? "waits" : "tries"}>
			{t(trying.waits ? "inLine" : "trying")}
			{trying.waits || open === undefined ? null : (
				<>
					{" "}
					<button
						className={styles.link}
						data-tung-watch=""
						onClick={() => open(trying.conversation as ConversationKey)}
						type="button"
					>
						{t("watch")}
					</button>
				</>
			)}
		</p>
	);
}

/** Nothing was said yet: what will stand here, and the press that finds out what should be true. */
export function NoPoints(props: Part) {
	const { t } = useMessages(messages);
	const { button, error } = useProving(props, "prove");
	return (
		<section className={styles.part}>
			<div className={styles.top}>
				<p className={`${styles.nothing} ${styles.quietly}`}>{t("empty")}</p>
				{button}
			</div>
			<Going now={props.now} />
			<ErrorLine text={error} />
		</section>
	);
}

export function PointsPart({
	session,
	points,
	...props
}: Part & {
	readonly session: SessionId;
	readonly points: readonly Point[];
}) {
	const { t } = useMessages(messages);
	const { tally, trying } = props.now;
	const rest = useRest()(tally);
	const whole = trying?.waits === false ? "running" : wholeOf("none", tally);
	const first = points.find(({ standing }) => standing === "failed");
	const { button, error } = useProving(props, tally.untried === tally.all ? "prove" : "proveAgain");
	return (
		<section className={styles.part}>
			<div className={`${styles.top} ${styles.head}`}>
				<Sign of={whole} />
				<div className={styles.stands}>
					<h3 className={styles.title} data-tung-proof={whole}>
						{t("head", tally.proven, tally.all)}
					</h3>
					{rest === "" ? null : <span className={styles.rest}>{rest}</span>}
				</div>
				{button}
			</div>
			<Going now={props.now} />
			<ErrorLine text={error} />
			<ul className={styles.results}>
				{points.map((point) => (
					// What it opens to at first is by how it stands: anew once that changes.
					<Row first={point === first} key={`${point.id} ${point.standing}`} point={point} session={session} />
				))}
			</ul>
		</section>
	);
}

function Row({
	session,
	point,
	first,
}: {
	readonly session: SessionId;
	readonly point: Point;
	readonly first: boolean;
}) {
	const { t } = useMessages(messages);
	const { text, standing, last } = point;
	const [open, setOpen] = useState(first);
	// Why it wasn't checked is all there is to say of it, unless some of the way was gone.
	const opens = last !== null && last.steps.length > 0;
	const note =
		standing === "failed"
			? last?.steps.find(({ held }) => !held)?.saw
			: standing === "unchecked"
				? last?.why
				: undefined;
	// What a ring or a tick says alone is said to those who can't see it.
	const quiet = standing === "proven" || standing === "untried";
	return (
		<li data-standing={standing} data-tung-point={point.id}>
			<button
				aria-expanded={opens ? open : undefined}
				className={`${styles.row} ${styles.point}`}
				disabled={!opens}
				onClick={() => setOpen(!open)}
				type="button"
			>
				<Sign of={standing} />
				<span className={styles.words}>{text}</span>
				<span className={styles.end} data-failed={standing === "failed" ? "" : undefined}>
					{quiet ? <span className={styles.unseen}>{t(standing)}</span> : t(standing)}
				</span>
				<span aria-hidden="true" className={styles.fold} data-open={open ? "" : undefined}>
					{opens ? <ExpandMoreIcon /> : null}
				</span>
				{note === undefined ? null : (
					<span
						className={`${styles.note} ${standing === "failed" ? styles.wrong : styles.hint}`}
						data-tung-point-note=""
					>
						{note}
					</span>
				)}
			</button>
			{opens && open ? <Tried last={last} point={point} session={session} /> : null}
		</li>
	);
}

function Tried({
	session,
	point: { id, text, standing },
	last,
}: {
	readonly session: SessionId;
	readonly point: Point;
	readonly last: Try;
}) {
	const { t } = useMessages(messages);
	const { steps, machine } = last;
	const shots = useMemo(() => {
		const of = { place: session as string as WorkspaceId, machine: machine as MachineId };
		const shot = ({ picture, film }: Seen, title: string, said: string | null): Shot[] =>
			picture === null ? [] : [{ ...of, ...picture, video: film, title, said }];
		return steps.flatMap(({ did, before, ...now }) => [
			...(before === null ? [] : shot(before, did, t("before"))),
			...shot(now, did, before === null ? null : t("after")),
		]);
	}, [session, machine, steps, t]);
	const words: Words = {
		close: t("close"),
		previous: t("previous"),
		next: t("next"),
		notPlayed: t("notPlayed"),
		play: (name) => t("play", name),
		larger: (name) => t("larger", name),
	};
	return (
		<div className={`${styles.under} ${styles.tried}`} data-tung-tried={id}>
			<p className={styles.hint}>
				{standing === "stale" ? <>{t(verdictOf(last) === "failed" ? "wasFailed" : "wasProven")} </> : null}
				{t("by")} <By last={last} />, <TimeAgo at={last.at as never} />
			</p>
			<Gallery name={`tung-proof-${id}`} shots={shots} words={words}>
				{(there, draw) => (
					<ol aria-label={text} className={styles.steps}>
						{steps.map((step, nth) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a try's steps never change, and two may read the same.
							<OneStep draw={draw} key={nth} nth={nth + 1} step={step} there={there} />
						))}
					</ol>
				)}
			</Gallery>
		</div>
	);
}

/** Who tried it, and the way there: an agent beside this session's, or a session of its own. */
function By({ last: { by, conversation, name } }: { readonly last: Try }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const open = useOpenConversation();
	if (conversation === "")
		return (
			<a className={styles.link} href={links.href({ kind: "workspace", workspace: by as string as WorkspaceId })}>
				{name}
			</a>
		);
	if (open === undefined) return t("byAgent");
	return (
		<button className={styles.link} onClick={() => open(conversation as ConversationKey)} type="button">
			{t("byAgent")}
		</button>
	);
}

function OneStep({
	step: { did, before, ...now },
	nth,
	there,
	draw,
}: {
	readonly step: Step;
	readonly nth: number;
	readonly there: readonly Shot[];
	readonly draw: (shot: Shot) => React.ReactNode;
}) {
	const { t } = useMessages(messages);
	const mine = there.filter(({ path }) => path === before?.picture?.path || path === now.picture?.path);
	return (
		<li className={styles.step} data-tung-step={now.held ? "held" : "failed"}>
			<span aria-hidden="true" className={styles.nth}>
				{now.held ? <small>{nth}</small> : <Sign of="failed" />}
			</span>
			<div className={styles.seen}>
				<span>{did}</span>
				{before === null ? null : <span className={styles.hint}>{t("sawBefore", before.saw)}</span>}
				<span className={now.held ? styles.hint : styles.missed}>
					{before === null ? now.saw : t("sawAfter", now.saw)}
				</span>
				{mine.length === 0 ? null : <div className={styles.shots}>{mine.map(draw)}</div>}
				{before === null || before.read === "" ? null : <Read of={before} said={t("readBefore")} />}
				{now.read === "" ? null : (
					<Read of={now} said={before === null || before.read === "" ? undefined : t("readAfter")} />
				)}
			</div>
		</li>
	);
}

/** What a program printed, or what was read underneath. Where it went well and there is a picture, a long one waits for a press. */
function Read({ said, of: { read, held, picture } }: { readonly said: string | undefined; readonly of: Seen }) {
	const folded = held && picture !== null && !tells(read);
	return (
		<div className={styles.read}>
			{said === undefined ? null : <span className={styles.hint}>{said}</span>}
			<Output folded={folded} text={read} />
		</div>
	);
}
