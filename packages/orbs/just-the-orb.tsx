// The start screen's sentence with Amp Orb picked: "in Amp Orb", not "in a scratch folder at Amp Orb", as there is no folder to
// speak of. The words are Pi's, so they are marked and their style (`button.module.css`) shows the machine's name in their
// place. Drawn only where a session is begun; there it also has
// the orb's size to choose, after the model.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CloudIcon, ErrorLine, RowSheet, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import styles from "./button.module.css";
import { MACHINE, NextSize, SIZES } from "./contract.ts";
import { messages } from "./messages.ts";
import { Sizes } from "./settings.tsx";
import type { StartAwayProps } from "./start-away.ts";

const PILL = "[data-coding-start-places] [data-sessions-location]";

/** Whether the start screen's sentence has Amp Orb picked, as it changes. */
export function useOrbPicked(): boolean {
	const [picked, setPicked] = useState(false);
	useEffect(() => {
		const places = document.querySelector("[data-coding-start-places]");
		const mark = () => setPicked(places?.textContent?.includes(MACHINE) === true);
		mark();
		if (places === null) return;
		const seen = new MutationObserver(mark);
		seen.observe(places, { childList: true, characterData: true, subtree: true });
		return () => seen.disconnect();
	}, []);
	return picked;
}

/** Tells `tung.worktrees` (`start-away.ts`) that a session begun now gets no copy. */
export function OrbAway({ children }: StartAwayProps) {
	return children(useOrbPicked());
}

export function JustTheOrb({ workspace }: { readonly workspace: WorkspaceId }) {
	const [picked, setPicked] = useState(false);
	useEffect(() => {
		const places = document.querySelector("[data-coding-start-places]");
		const mark = () => {
			setPicked(places?.textContent?.includes(MACHINE) === true);
			for (const pill of document.querySelectorAll<HTMLElement>(PILL)) {
				const words = pill.querySelector<HTMLElement>(":scope > span");
				if (words === null) continue;
				if (words.textContent?.endsWith(MACHINE) !== true) words.removeAttribute("data-tung-just-orb");
				else if (words.dataset.tungJustOrb !== MACHINE) {
					// The words themselves are as small as can be, so what stands for them has the pill's size.
					words.style.setProperty("--tung-orb-size", getComputedStyle(pill).fontSize);
					words.dataset.tungJustOrb = MACHINE;
				}
			}
		};
		mark();
		if (places === null) return;
		const seen = new MutationObserver(mark);
		seen.observe(places, { childList: true, characterData: true, subtree: true });
		return () => seen.disconnect();
	}, []);
	return picked ? <SizeButton key={workspace} workspace={workspace} /> : null;
}

const READ = ["size"] as const;

function SizeButton({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(NextSize, { workspace }, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held?.plain);
	const [open, setOpen] = useState(false);
	const now = SIZES.find(({ size }) => size === held?.data.size);
	// Not Pi's owner, or still loading.
	if (held === undefined || now === undefined) return null;
	return (
		<>
			<Button
				aria-haspopup="dialog"
				className={styles.button}
				data-tung-orb-next={now.size}
				density="compact"
				hierarchy="tertiary"
				iconStart={<CloudIcon />}
				onClick={() => setOpen(true)}
				title={t("sizeNext")}
			>
				<span className={styles.name}>{t("sizeName", now.cpus, now.memory)}</span>
			</Button>
			{!open ? null : (
				<RowSheet
					data={{ "data-tung-orb-sizes": "" }}
					Icon={CloudIcon}
					line={undefined}
					onClose={() => setOpen(false)}
					title={t("sizeNext")}
				>
					{({ close }) => (
						<>
							<Sizes
								now={now.size}
								onChoose={
									action.pending
										? undefined
										: async (size) => {
												const done = await action.run((ctx) => held.plain.choose({ size }, ctx));
												if (done.kind === "done") close();
											}
								}
							/>
							<ErrorLine text={action.error} />
						</>
					)}
				</RowSheet>
			)}
		</>
	);
}
