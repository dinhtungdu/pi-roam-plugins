// A topic's skills as a ring, its sign in a list: a sector for each, filled from the inside out as far as it is known.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Topic } from "./contract.ts";
import { messages } from "./messages.ts";
import { progressOf } from "./rules.ts";
import styles from "./tutor.module.css";

const LEVELS = 5;
const INNER = 20;
const BAND = 6;
const GAP = 0.6;

export function Ring({ topic }: { readonly topic: Topic }) {
	const { t } = useMessages(messages);
	const whole = LEVELS * BAND;
	return (
		<svg
			aria-label={t("ring", progressOf(topic))}
			className={styles.ring}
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
function segment(index: number, count: number, inner: number, deep: number): string {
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
