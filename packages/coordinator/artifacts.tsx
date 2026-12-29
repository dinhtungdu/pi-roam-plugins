// What the coordinator and its threads made for people, as cards in a line that goes sideways: each the thing's own view,
// drawn by Pi and shrunk to a picture once it comes into sight, over its name. A press opens it beside the chat; all of
// them are in Context. After `artifacts.tsx` of https://github.com/benvinegar/pi-roam-projects (MIT, © Ben Vinegar).

import { Card } from "@earendil-works/elanor-react";
import type { SelectionRow, ThingId } from "@earendil-works/pi-roam/v1";
import { HostedView, useKindIcon, useLinks } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useRef, useState } from "react";
import styles from "./app.module.css";

/** How many show, the newest: each is a live view. */
export const ARTIFACTS_SHOWN = 8;

export function Artifacts({ rows }: { readonly rows: readonly SelectionRow<ThingId>[] }) {
	const links = useLinks();
	return (
		<div className={styles.artifacts}>
			{rows.slice(0, ARTIFACTS_SHOWN).map((row) => {
				const link = (
					// biome-ignore lint/a11y/useAnchorContent: the card's own children are its content.
					<a href={links.href({ kind: "thing", workspace: row.parent, thing: row.row })} title={row.name} />
				);
				return (
					<Card
						className={styles.artifact}
						data-coordinator-artifact={row.row}
						key={row.row}
						padded={false}
						render={link}
					>
						<Preview row={row} />
						<span className={styles.artifactFoot}>
							<span className={styles.called}>{row.name}</span>
							<TimeAgo at={row.touchedAt} className={styles.time} />
						</span>
					</Card>
				);
			})}
		</div>
	);
}

const NO_PIECE: readonly string[] = [];
const STAYS = () => {};

/** A thing's view as a picture: nothing in it takes a press, the keyboard or a screen reader's attention. */
function Preview({ row }: { readonly row: SelectionRow<ThingId> }) {
	const Icon = useKindIcon()(row.kind);
	const box = useRef<HTMLSpanElement>(null);
	const [seen, setSeen] = useState(false);
	useEffect(() => {
		if (box.current === null) return;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
			setSeen(true);
			observer.disconnect();
		});
		observer.observe(box.current);
		return () => observer.disconnect();
	}, []);
	return (
		<span aria-hidden="true" className={styles.preview} ref={box}>
			<Icon />
			{seen ? (
				<span className={styles.previewed} inert>
					<HostedView
						onPiece={STAYS}
						piece={NO_PIECE}
						target={{ kind: "thing", workspace: row.parent, thing: row.row }}
					/>
				</span>
			) : null}
		</span>
	);
}
