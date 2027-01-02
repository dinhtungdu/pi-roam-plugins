// An assistant's settings: his model (`model-rows.tsx`), then what he may do, each kind with its three answers.
import { SegmentedControl } from "@earendil-works/elanor-react";
import { ErrorLine, KeyIcon, RowSheet, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { RailAction } from "@earendil-works/pi-roam/v1/web/coding";
import { useSyncExternalStore } from "react";
import { ABILITIES, type Say } from "./abilities.ts";
import { CAST } from "./cast.ts";
import type { Character } from "./character.ts";
import { messages } from "./messages.ts";
import { useHouse, useMine } from "./mine.ts";
import { ModelRows } from "./model-rows.tsx";
import styles from "./permissions.module.css";
import { assistantsPlugin } from "./plugin.ts";

const SAYS = ["free", "ask", "never"] as const satisfies readonly Say[];

/** Whose sheet is open, by his session: the menu that opens it is asked outside of any component. */
let open: string | undefined;
const watchers = new Set<() => void>();
export function showPermissions(session: string | undefined): void {
	open = session;
	for (const tell of watchers) tell();
}
const useOpen = () =>
	useSyncExternalStore(
		(tell) => {
			watchers.add(tell);
			return () => watchers.delete(tell);
		},
		() => open,
	);

/** The sessions that are an assistant's, for the menu (`its-acts.tsx`). */
export const theirs = new Set<string>();

export const Permissions: RailAction = {
	id: assistantsPlugin.id("permissions"),
	title: messages.message("permissions"),
	order: 71,
	icon: KeyIcon,
	appliesTo: (row) => row.kind === "workspace" && theirs.has(row.workspace),
	run: async (row) => {
		if (row.kind === "workspace") showPermissions(row.workspace);
	},
};

export const PermissionSheets = () => CAST.map((him) => <Sheet him={him} key={him.id} />);

function Sheet({ him }: { readonly him: Character }) {
	const { t } = useMessages(messages);
	const mine = useMine();
	const house = useHouse(him);
	const action = useAction(mine);
	const shown = useOpen();
	if (mine === undefined || house === undefined || shown !== house.session) return null;
	return (
		<RowSheet
			data={{ "data-assistant-permissions": him.id }}
			Icon={KeyIcon}
			line={t("hint", him.name)}
			onClose={() => showPermissions(undefined)}
			title={t("permissions")}
		>
			{() => (
				<>
					<ModelRows session={house.session} />
					<ul className={styles.list}>
						{ABILITIES.map((ability) => (
							<li className={styles.row} key={ability}>
								<span className={styles.what}>{t(ability)}</span>
								<SegmentedControl.Root<Say>
									aria-label={t(ability)}
									className={styles.says}
									data-assistant-may={ability}
									onValueChange={([say]) => {
										if (say === undefined) return;
										void action.overlap((ctx) => mine.plain.allow({ character: him.id, ability, say }, ctx));
									}}
									value={[house.may[ability]]}
								>
									{SAYS.map((say) => (
										<SegmentedControl.Item data-assistant-say={say} key={say} value={say}>
											{t(say === "ask" ? "ask1" : say)}
										</SegmentedControl.Item>
									))}
								</SegmentedControl.Root>
							</li>
						))}
					</ul>
					<p className={styles.beyond}>{t("beyond")}</p>
					<ErrorLine text={action.error} />
				</>
			)}
		</RowSheet>
	);
}
