// What a person has sent and isn't in the chat yet: a quiet line each, over the message field, where the message comes
// next. It says why one came back, too.
import { Button } from "@earendil-works/elanor-react";
import { createPortal, ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useEffect, useState } from "react";
import styles from "./dictate.module.css";
import { MicIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import type { State } from "./recorder.ts";
import type { Item } from "./route.ts";
import { clock } from "./wave.tsx";

/** So long the last of it may take before a person is asked to stay for it. */
const SLOW_MS = 1500;

type Back = Extract<State, { kind: "left" }>;

export function Sent({
	near,
	items,
	here,
	back,
	undo,
}: {
	/** An element of the message box it is about. */
	readonly near: RefObject<HTMLElement | null>;
	readonly items: readonly Item[];
	/** Those of them that aren't whole on the server yet. */
	readonly here: ReadonlySet<string>;
	/** What waits for a word on it. */
	readonly back: Back | undefined;
	readonly undo: (id: string) => void;
}) {
	const place = usePlace(near, items.length > 0 || back?.why !== undefined);
	if (place === undefined) return null;
	return createPortal(
		<>
			{back?.why === undefined ? null : <Why back={back} />}
			{items.map((item) => (
				<Line here={here.has(item.id)} item={item} key={item.id} undo={undo} />
			))}
		</>,
		place,
	);
}

function Line({
	item: { id, seconds },
	here,
	undo,
}: {
	readonly item: Item;
	readonly here: boolean;
	readonly undo: (id: string) => void;
}) {
	const { t } = useMessages(messages);
	const [slow, setSlow] = useState(false);
	const [undone, setUndone] = useState(false);
	useEffect(() => {
		if (!here) return setSlow(false);
		const timer = setTimeout(() => setSlow(true), SLOW_MS);
		return () => clearTimeout(timer);
	}, [here]);
	return (
		<div className={styles.line} data-tung-dictated={slow ? "here" : "sending"}>
			<MicIcon />
			<output data-busy={slow ? undefined : ""}>{t(slow ? "here" : "sending")}</output>
			<time>{clock(seconds)}</time>
			{here ? null : (
				<Button
					data-tung-dictation="unsend"
					density="compact"
					disabled={undone}
					hierarchy="tertiary"
					onClick={() => {
						setUndone(true);
						undo(id);
					}}
				>
					{t("undo")}
				</Button>
			)}
		</div>
	);
}

function Why({ back: { why, missing = "" } }: { readonly back: Back }) {
	const { t } = useMessages(messages);
	const said = {
		heard: t("notHeard"),
		setup: t("notSetup", missing),
		broken: t("notBroken"),
		cut: t("notCut"),
		closed: t("notClosed"),
		unsent: t("notUnsent"),
		undone: undefined,
	}[why ?? "undone"];
	if (said === undefined) return null;
	return (
		<div className={styles.why} data-tung-dictated="back">
			{why === "heard" ? <output>{said}</output> : <ErrorLine text={said} />}
		</div>
	);
}

/** An element of ours over the field, while there is something to say: Pi has no slot there, and draws around it. */
export function usePlace(near: RefObject<HTMLElement | null>, wanted: boolean): HTMLElement | undefined {
	const [place, setPlace] = useState<HTMLElement>();
	useEffect(() => {
		const field = wanted ? near.current?.closest("[data-composer-field]") : undefined;
		if (!field) return;
		const made = document.createElement("div");
		made.className = styles.sent ?? "";
		made.dataset.studioRests = "";
		field.before(made);
		setPlace(made);
		return () => {
			setPlace(undefined);
			made.remove();
		};
	}, [near, wanted]);
	return place;
}
