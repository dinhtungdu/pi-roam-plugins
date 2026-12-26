// A long text that shows what matters of it first: what a command printed, what a goal wants. The rest is one press
// away and then stands on the page itself, never in a small window to scroll in.
import { Button } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import styles from "./checks.module.css";
import { messages } from "./messages.ts";
import { gistOf } from "./rules.ts";

/** How much of a goal is read at a glance: two or three lines of a phone. */
const WISH = 140;

/** `folded`: only a press shows any of it. */
export function Output({ text, folded = false }: { readonly text: string; readonly folded?: boolean }) {
	const gist = folded ? "" : gistOf(text);
	return (
		<Excerpt cut={gist !== text} folded={folded}>
			{(all) =>
				folded && !all ? null : (
					<pre className={styles.output} data-tung-check-output="">
						{all ? text : gist}
					</pre>
				)
			}
		</Excerpt>
	);
}

export function Wish({ text }: { readonly text: string }) {
	return (
		<Excerpt cut={text.length > WISH || text.split("\n").length > 3}>
			{(all) => (
				<p className={styles.wish} data-cut={all ? undefined : ""}>
					{text}
				</p>
			)}
		</Excerpt>
	);
}

function Excerpt({
	cut,
	folded = false,
	children,
}: {
	/** Whether there is more than it shows at first. */
	readonly cut: boolean;
	readonly folded?: boolean;
	readonly children: (all: boolean) => React.ReactNode;
}) {
	const { t } = useMessages(messages);
	const [all, setAll] = useState(false);
	return (
		<div className={styles.excerpt}>
			{children(all || !cut)}
			{cut ? (
				<Button
					aria-expanded={all}
					className={`${styles.press} ${styles.quiet}`}
					data-tung-checks-all=""
					density="compact"
					hierarchy="tertiary"
					onClick={() => setAll(!all)}
				>
					{t(all ? (folded ? "hide" : "less") : folded ? "underneath" : "all")}
				</Button>
			) : null}
		</div>
	);
}
