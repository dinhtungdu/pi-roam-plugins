// The start screen's sentence with Amp Orb picked: "in Amp Orb", not "in a scratch folder at Amp Orb", as there is no folder to
// speak of. The words are Pi's, so they are marked and their style (`button.module.css`) shows the machine's name in their
// place. Drawn only where a session is begun; there it also has the orb's size to choose, after the model, whenever a session
// begun now starts in an orb, and it tells `tung.worktrees` so (`start-away.ts`).
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CloudIcon, ErrorLine, RowSheet, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import styles from "./button.module.css";
import { MACHINE, NextSize, SIZES, StartFolder } from "./contract.ts";
import { messages } from "./messages.ts";
import { Sizes } from "./settings.tsx";
import type { StartAwayProps } from "./start-away.ts";

const PILL = "[data-coding-start-places] [data-sessions-location]";
const NONE = [] as const;

/** What `StartFolder` says of the place; `undefined` until it answered. */
type Found = { readonly orb: boolean };

/** `StartFolder`'s answer for `workspace`, once it came. */
function useStartFolder(workspace: WorkspaceId): Found | undefined {
	const hold = useHeld(StartFolder, { workspace }, NONE);
	const start = hold.kind === "ready" ? hold.held.plain : undefined;
	const finding = useAction(start);
	const [found, setFound] = useState<Found>();
	const find = useEffectEvent(async () => {
		const done = await finding.overlap((ctx) => start!.find({}, ctx));
		if (done.kind === "done") setFound(done.value);
	});
	const ready = start !== undefined;
	useEffect(() => {
		if (ready) void find();
	}, [ready]);
	return found;
}

/**
 * Whether a session begun now starts in an orb: Amp Orb picked in the start screen's sentence, or nothing picked where the
 * place's default is an orb.
 */
export function useOrbHere(workspace: WorkspaceId): boolean {
	const found = useStartFolder(workspace);
	const [said, setSaid] = useState<"orb" | "other" | "none">("none");
	useEffect(() => {
		const places = document.querySelector("[data-coding-start-places]");
		const mark = () => {
			const picked = places?.querySelector("[data-sessions-location]") ?? null;
			setSaid(picked === null ? "none" : places?.textContent?.includes(MACHINE) === true ? "orb" : "other");
		};
		mark();
		if (places === null) return;
		const seen = new MutationObserver(mark);
		seen.observe(places, { childList: true, characterData: true, subtree: true });
		return () => seen.disconnect();
	}, []);
	return said === "orb" || (said === "none" && found?.orb === true);
}

/** Tells `tung.worktrees` (`start-away.ts`) that a session begun now gets no copy. */
export function OrbAway({ workspace, children }: StartAwayProps) {
	return children(useOrbHere(workspace));
}

export function JustTheOrb({ workspace }: { readonly workspace: WorkspaceId }) {
	useEffect(() => {
		const places = document.querySelector("[data-coding-start-places]");
		const mark = () => {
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
	const here = useOrbHere(workspace);
	return here ? <SizeButton key={workspace} workspace={workspace} /> : null;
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
