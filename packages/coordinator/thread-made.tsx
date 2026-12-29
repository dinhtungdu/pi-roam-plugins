// What came of a thread, on a line that hangs from its sign: what other plugins say of its session, such as its pull
// request, and the documents, widgets and boards it made, each a press away, and the pictures it showed. After the thread rows of
// https://github.com/benvinegar/pi-roam-projects (MIT, © Ben Vinegar).

import { Chip } from "@earendil-works/elanor-react";
import type { SelectionRow, SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { Components, useKindIcon, useLinks, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, type ReactNode, useMemo } from "react";
import styles from "./app.module.css";
import { SESSION_SIGNS, type SessionSignProps } from "./session-sign.ts";
import { ThreadPictures } from "./thread-pictures.tsx";

/** How many a thread's row names, the newest: all are in Context. */
const NAMED = 3;

export function ThreadMade({
	session,
	made,
	pictures,
}: {
	readonly session: SessionId;
	readonly pictures: readonly string[];
	readonly made: readonly SelectionRow<ThingId>[];
}) {
	const links = useLinks();
	const iconOf = useKindIcon();
	return (
		<Signs session={session}>
			{(signs) =>
				signs.length === 0 && made.length === 0 && pictures.length === 0 ? null : (
					<div className={styles.made} data-coordinator-thread-made="">
						{signs}
						{made.slice(0, NAMED).map(({ row, kind, name, parent }) => {
							const Icon = iconOf(kind);
							const link = (
								// biome-ignore lint/a11y/useAnchorContent: the chip's own children are its content.
								<a href={links.href({ kind: "thing", workspace: parent, thing: row })} title={name} />
							);
							return (
								<Chip.Root data-coordinator-thread-thing={row} key={row} render={link} variant="soft">
									<Chip.Icon>
										<Icon />
									</Chip.Icon>
									<span className={styles.chipName}>{name}</span>
								</Chip.Root>
							);
						})}
						{pictures.length === 0 ? null : <ThreadPictures paths={pictures} session={session} />}
					</div>
				)
			}
		</Signs>
	);
}

/** What plugins say of `session` (`session-sign.ts`), each asked in turn, for `children` to draw together. */
function Signs({
	session,
	children,
}: {
	readonly session: SessionId;
	readonly children: (signs: readonly ReactNode[]) => ReactNode;
}) {
	const registered = useRegistry(Components);
	const all = useMemo(
		() =>
			[...(registered ?? [])].flatMap(([name, { value }]) =>
				// The registry keeps each part under its name, with that name's props.
				name.startsWith(SESSION_SIGNS)
					? [{ name, From: value.component as unknown as ComponentType<SessionSignProps> }]
					: [],
			),
		[registered],
	);
	return all.reduceRight<(signs: readonly ReactNode[]) => ReactNode>(
		(next, { name, From }) =>
			(signs) => (
				<From key={name} session={session}>
					{(sign) =>
						next(
							sign === undefined
								? signs
								: [
										...signs,
										<Chip.Root data-coordinator-thread-sign="" key={name} variant="soft">
											<Chip.Icon>
												<sign.Icon />
											</Chip.Icon>
											<span className={styles.chipName}>{sign.says}</span>
										</Chip.Root>,
									],
						)
					}
				</From>
			),
		children,
	)([]);
}
