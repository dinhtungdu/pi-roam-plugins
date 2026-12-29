// A part of the threads' list under a heading that folds it: Pi's heading for a group of rows, and what is folded kept per
// workspace, person and device. The heading's look follows the Threads panel of pi-roam-projects.

import { Collapsible } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ExpandMoreIcon, RowHeading, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import styles from "./app.module.css";
import { Folded } from "./slots.ts";

export function Folding({
	id,
	title,
	workspace,
	open: held = false,
	children,
}: {
	readonly id: string;
	readonly title: string;
	readonly workspace: WorkspaceId;
	/** It stays unfolded, whatever was folded: something in it was searched for. */
	readonly open?: boolean;
	readonly children: ReactNode;
}) {
	const [folded, setFolded] = usePageSlot(Folded, workspace);
	return (
		<Collapsible.Root
			data-coordinator-group={id}
			onOpenChange={(next: boolean) => setFolded(next ? folded.filter((each) => each !== id) : [...folded, id])}
			open={held || !folded.includes(id)}
			render={<section />}
		>
			<div className={styles.heading}>
				<RowHeading>
					<Collapsible.Trigger className={styles.fold} data-coordinator-fold={id} disabled={held}>
						<span>{title}</span>
						<ExpandMoreIcon />
					</Collapsible.Trigger>
				</RowHeading>
			</div>
			<Collapsible.Panel>{children}</Collapsible.Panel>
		</Collapsible.Root>
	);
}
