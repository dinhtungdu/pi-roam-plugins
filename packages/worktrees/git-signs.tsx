// Git's two signs, as GitHub draws them and in its colours: a pull request that is open, green, and work that is merged,
// purple. Pi's icons have only arrows for these.
import styles from "./git-signs.module.css";

/** On the main branch, by a push or by its pull request. */
export function MergedSign() {
	return (
		<svg
			aria-hidden="true"
			className={`${styles.sign} ${styles.merged}`}
			data-tung-git="merged"
			height="16"
			viewBox="0 0 16 16"
			width="16"
		>
			<circle cx="4.25" cy="3.25" r="1.75" />
			<circle cx="4.25" cy="12.75" r="1.75" />
			<circle cx="11.75" cy="8.5" r="1.75" />
			<path d="M4.25 5v6M4.25 5c0 2.2 1.8 3.5 4 3.5H10" />
		</svg>
	);
}

/** In a pull request that is open. */
export function PullSign() {
	return (
		<svg
			aria-hidden="true"
			className={`${styles.sign} ${styles.open}`}
			data-tung-git="open"
			height="16"
			viewBox="0 0 16 16"
			width="16"
		>
			<circle cx="3.75" cy="3.25" r="1.75" />
			<circle cx="3.75" cy="12.75" r="1.75" />
			<circle cx="12.25" cy="12.75" r="1.75" />
			<path d="M3.75 5v6M12.25 11V5.25a2 2 0 0 0-2-2H7.75M9.75 1.25l-2 2 2 2" />
		</svg>
	);
}
