// A topic's skills as the way through it, in teaching order: how far each has come, which are due for review, and where
// the learner is, with whatever is given for that place. A skill unfolds to its answers. The final assessment is the end.
import { ChevronRightIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { Answer, Skill, Topic } from "./contract.ts";
import { messages } from "./messages.ts";
import { dueSkills, keptByReviews, nextSkill, stageOf } from "./rules.ts";
import styles from "./skill-path.module.css";

export function SkillPath({
	topic,
	log,
	children,
}: {
	readonly topic: Topic;
	readonly log: readonly Answer[];
	/** What stands where the learner is, on the topic's own page: there a skill unfolds too. Beside a lesson, nothing. */
	readonly children?: ReactNode;
}) {
	const { t } = useMessages(messages);
	const page = children !== undefined;
	const next = nextSkill(topic, log)?.name;
	const due = new Set(dueSkills(topic, Date.now()).map(({ name }) => name));
	const stage = stageOf(topic);
	const mastered = stage === "mastered";
	return (
		<ol className={styles.path}>
			{topic.skills.map((skill) => {
				const here = skill.name === next;
				const answers = page ? log.filter((answer) => answer.skill === skill.name).reverse() : [];
				const head = (
					<span className={styles.words}>
						<span className={styles.name}>{skill.name}</span>
						{due.has(skill.name) ? (
							<span className={styles.due}>{t("dueNow")}</span>
						) : here ? (
							<span className={styles.quiet}>{t("here")}</span>
						) : null}
					</span>
				);
				return (
					<Step
						dot={<Dot due={due.has(skill.name)} here={here} level={skill.level} target={topic.target} />}
						here={here}
						key={skill.name}
						name={skill.name}
						page={page}
						state={stateOf(skill)}
					>
						{answers.length === 0 ? (
							<div className={styles.head}>{head}</div>
						) : (
							<details className={styles.answers}>
								<summary className={styles.head}>
									{head}
									<ChevronRightIcon className={styles.turn} />
								</summary>
								{answers.map((answer) => (
									<Given answer={answer} key={answer.at} />
								))}
							</details>
						)}
						{here && page ? (
							<>
								<LastTime answer={answers[0]} />
								{children}
							</>
						) : null}
					</Step>
				);
			})}
			<Step
				dot={<Dot due={false} here={next === undefined && !mastered} level={mastered ? 1 : 0} target={1} />}
				here={next === undefined}
				page={page}
				state={mastered ? "done" : "ahead"}
			>
				<div className={styles.head}>
					<span className={styles.name}>{t("stage_assessment")}</span>
				</div>
				{next === undefined ? children : null}
			</Step>
		</ol>
	);
}

type State = "done" | "begun" | "ahead";
const stateOf = (skill: Skill): State => (keptByReviews(skill) ? "done" : skill.level > 0 ? "begun" : "ahead");

function Step({
	name,
	state,
	here,
	page,
	dot,
	children,
}: {
	readonly name?: string;
	readonly state: State;
	readonly here: boolean;
	readonly page: boolean;
	readonly dot: ReactNode;
	readonly children: ReactNode;
}) {
	const step = useRef<HTMLLIElement>(null);
	// The page opens where the learner is, however far along the way that is.
	useLayoutEffect(() => {
		const at = step.current;
		if (!here || !page || at === null) return;
		const end = at.closest("main")?.getBoundingClientRect().bottom ?? innerHeight;
		if (at.getBoundingClientRect().bottom > end) at.scrollIntoView({ block: "center" });
	}, [here, page]);
	return (
		<li
			aria-current={here ? "step" : undefined}
			className={styles.step}
			data-state={state}
			data-tutor-skill={name}
			ref={step}
		>
			{dot}
			<div className={styles.body}>{children}</div>
		</li>
	);
}

/** How far a skill is: an arc toward the target, whole and ticked once it is there. */
function Dot({
	level,
	target,
	due,
	here,
}: {
	readonly level: number;
	readonly target: number;
	readonly due: boolean;
	readonly here: boolean;
}) {
	const { t } = useMessages(messages);
	const whole = level >= target;
	return (
		<svg
			aria-label={t("level", level, target)}
			className={styles.dot}
			data-due={due ? "" : undefined}
			role="img"
			viewBox="0 0 24 24"
		>
			<circle className={whole ? styles.whole : styles.track} cx="12" cy="12" r="10" />
			{whole ? <path className={styles.tick} d="M7.5 12.3l3 3 6-6.3" /> : null}
			{whole || level === 0 ? null : (
				<circle
					className={styles.arc}
					cx="12"
					cy="12"
					pathLength={target}
					r="10"
					strokeDasharray={`${level} ${target}`}
					transform="rotate(-90 12 12)"
				/>
			)}
			{here && !whole ? <circle className={styles.here} cx="12" cy="12" r="4" /> : null}
		</svg>
	);
}

/** What the last answer showed, where it didn't hold: that is what the next lesson goes on from. */
function LastTime({ answer }: { readonly answer: Answer | undefined }) {
	const { t } = useMessages(messages);
	if (answer === undefined || answer.grade === "correct") return null;
	return <p className={styles.last}>{t("lastTime", answer.why)}</p>;
}

function Given({ answer }: { readonly answer: Answer }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.given}>
			<p className={styles.question}>{answer.question}</p>
			<p className={styles.said}>{answer.answer}</p>
			<p className={styles.quiet}>
				{t(`grade_${answer.grade}`)} · {answer.why}
			</p>
		</div>
	);
}
