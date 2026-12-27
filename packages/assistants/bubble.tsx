// What he says, in a bubble that grows out of him: his words come as he would say them, and three dots while he thinks.
import { useEffect, useState } from "react";
import styles from "./bubble.module.css";

/** A letter each so many ms, and never longer than this for all of it. */
const LETTER_MS = 14;
const ALL_MS = 900;

/** `from`: the side of the bubble he is on. */
export function Bubble({ words, from }: { readonly words: string; readonly from: "start" | "top" | "bottom" }) {
	const said = useSpoken(words);
	return (
		<span className={styles.bubble} data-assistant-bubble={words === "" ? "thinks" : "says"} data-from={from}>
			{words === "" ? (
				<span className={styles.dots}>
					<i />
					<i />
					<i />
				</span>
			) : (
				// All of it is there from the start, so that the bubble has its size and a reader hears it once.
				<span className={styles.words}>
					{words.slice(0, said)}
					<span className={styles.unsaid}>{words.slice(said)}</span>
				</span>
			)}
		</span>
	);
}

/** How many of `words`' letters are said by now. */
function useSpoken(words: string): number {
	const [spoken, setSpoken] = useState({ words, count: 0 });
	const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
	useEffect(() => {
		if (still || words === "") return;
		const begun = performance.now();
		const each = Math.min(LETTER_MS, ALL_MS / words.length);
		let frame = 0;
		const go = (now: number) => {
			const count = Math.min(words.length, Math.ceil((now - begun) / each));
			setSpoken({ words, count });
			if (count < words.length) frame = requestAnimationFrame(go);
		};
		frame = requestAnimationFrame(go);
		return () => cancelAnimationFrame(frame);
	}, [words, still]);
	return still ? words.length : spoken.words === words ? spoken.count : 0;
}
