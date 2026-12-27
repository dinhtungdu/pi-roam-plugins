// A topic's skills as a ring: a sector per skill, a band per level from the inside out, the target as a dashed circle.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Topic } from "./contract.ts";
import { messages } from "./messages.ts";
import { progressOf } from "./rules.ts";
import styles from "./tutor.module.css";

const LEVELS = [1, 2, 3, 4, 5] as const;
const INNER = 20;
const BAND = 6;
const GAP = 0.6;

export function Ring({ topic }: { readonly topic: Topic }) {
	const { t } = useMessages(messages);
	const percent = progressOf(topic);
	const levels = topic.skills.map((skill) => skill.level);
	const names = topic.skills.map((skill) => skill.name);
	return (
		<svg aria-label={t("ring", percent)} className={styles.ring} role="img" viewBox="-52 -52 104 104">
			{levels.map((level, sector) =>
				LEVELS.map((band) => (
					<path
						key={`${names[sector] ?? ""}/${band}`}
						className={band <= level ? styles.filled : styles.empty}
						d={segment(sector, levels.length, INNER + (band - 1) * BAND)}
					/>
				)),
			)}
			<circle className={styles.target} r={INNER + topic.target * BAND - GAP / 2} />
			<text className={styles.percent} dominantBaseline="central" textAnchor="middle">
				{`${percent}%`}
			</text>
		</svg>
	);
}

/** The same in a list's row, as large as its sign: each skill filled as far as it is known, without what is too fine to see there. */
export function SmallRing({ topic }: { readonly topic: Topic }) {
	const { t } = useMessages(messages);
	const whole = LEVELS.length * BAND;
	return (
		<svg
			aria-label={t("ring", progressOf(topic))}
			className={styles.smallRing}
			data-tutor-ring=""
			role="img"
			viewBox="-50 -50 100 100"
		>
			{topic.skills.map(({ name, level }, sector) => (
				<g key={name}>
					<path className={styles.empty} d={segment(sector, topic.skills.length, INNER, whole)} />
					{level === 0 ? null : (
						<path className={styles.filled} d={segment(sector, topic.skills.length, INNER, level * BAND)} />
					)}
				</g>
			))}
		</svg>
	);
}

/** The outline of one band of sector `index` of `count`, from radius `inner` outward, `deep` with its gap. */
function segment(index: number, count: number, inner: number, deep = BAND): string {
	const outer = inner + deep - GAP;
	// A single sector still leaves a gap: an arc from a point to itself draws nothing.
	const pad = 0.03;
	const from = (index / count) * 2 * Math.PI + pad;
	const to = ((index + 1) / count) * 2 * Math.PI - pad;
	const large = to - from > Math.PI ? 1 : 0;
	const at = (radius: number, angle: number) =>
		`${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`;
	return `M${at(inner, from)} L${at(outer, from)} A${outer} ${outer} 0 ${large} 1 ${at(outer, to)} L${at(inner, to)} A${inner} ${inner} 0 ${large} 0 ${at(inner, from)}Z`;
}
