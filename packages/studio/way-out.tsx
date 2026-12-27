// The way from a chat to everything else on a phone: the bar at its foot is away there, and the character of the app shown stands in
// the chat's row for it, grey and still, as the chat is what one looks at. A press on it brings the bar up in place of the row; a press beside it, on the app shown or Back puts it away.
// A dot on the character says that something in the bar waits for the person.
import { createPortal, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useState } from "react";
import { barNow, setBar, useBar } from "./bar-away.ts";
import { CharacterOf } from "./character-of.tsx";
import { Hanging } from "./hanging.tsx";
import { messages } from "./messages.ts";
import { StudioHome } from "./plugin.ts";
import { useSwitch } from "./switch.ts";
import styles from "./way-out.module.css";

const DOCK = "[data-studio-dock]";

/** `rests`: the message box of `foot` is a pill, so its row is there. */
export function WayOut({ foot, rests }: { readonly foot: HTMLElement; readonly rests: boolean }) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const place = usePlace(foot);
	const [shown, left] = [useIsShown(foot), useLeft(foot, rests)];
	const bar = useBar();
	const app = useSwitch().apps.find(({ now }) => now)?.id ?? StudioHome;
	// With words left in the box there is no row, and so the bar.
	const away = shown && !left;
	useLayoutEffect(() => {
		if (!away) return;
		setBar("away");
		return () => setBar("here");
	}, [away]);
	const putAway = useEffectEvent(() => sheet.close());
	const waits = useDock(() => barNow() === "up" && putAway());
	useEffect(() => {
		if (bar !== "up") return;
		const press = (event: Event) => {
			const { target } = event;
			const dock = document.querySelector(DOCK);
			// What was called up out of the bar has its own way back.
			if (dock === null || dock.querySelector('[aria-expanded="true"]') !== null) return;
			if (!(target instanceof Element) || target.closest(`${DOCK} a:not([aria-current]), ${DOCK} button`) !== null)
				return;
			// On the app shown it does no more than this.
			if (dock.contains(target)) {
				event.preventDefault();
				event.stopPropagation();
			}
			putAway();
		};
		document.addEventListener("click", press, true);
		return () => document.removeEventListener("click", press, true);
	}, [bar]);
	const up = () => {
		sheet.open("bar", { ended: () => barNow() === "up" && setBar("away") });
		setBar("up");
	};
	return place === undefined
		? null
		: createPortal(
				<CharacterOf id={app}>
					{(character) => (
						<button
							aria-label={t("apps")}
							className={styles.way}
							data-studio-way=""
							data-studio-waits={waits ? "" : undefined}
							onClick={up}
							type="button"
						>
							{character === undefined ? null : <Hanging character={character} down />}
						</button>
					)}
				</CharacterOf>,
				place,
			);
}

/** An element of ours at the start of the row. */
function usePlace(foot: HTMLElement): HTMLElement | undefined {
	const [place, setPlace] = useState<HTMLElement>();
	useEffect(() => {
		const made = document.createElement("span");
		made.className = styles.place ?? "";
		foot.prepend(made);
		setPlace(made);
		return () => made.remove();
	}, [foot]);
	return place;
}

/** Whether the chat of `foot` is what the page shows, and not a view beside it. */
function useIsShown(foot: HTMLElement): boolean {
	const [shown, setShown] = useState(false);
	useLayoutEffect(() => {
		const look = () => setShown(foot.offsetHeight > 0);
		look();
		const resized = new ResizeObserver(look);
		resized.observe(foot);
		return () => {
			resized.disconnect();
			setShown(false);
		};
	}, [foot]);
	return shown;
}

/** After the cursor has gone, as a browser's own keyboard does. */
const LEFT_MS = 100;

/** Whether the box was left with words in it. From then on, until it is empty: a finger back in it finds all where it was. */
function useLeft(foot: HTMLElement, rests: boolean): boolean {
	const [left, setLeft] = useState(false);
	const writes = useCallback(() => foot.querySelector("[data-message]") === document.activeElement, [foot]);
	// Before it is seen: opened with words in it already, nothing moves a moment later.
	useLayoutEffect(() => setLeft(!rests && !writes()), [rests, writes]);
	useEffect(() => {
		if (rests) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const look = () => {
			clearTimeout(timer);
			timer = setTimeout(() => !writes() && setLeft(true), LEFT_MS);
		};
		foot.addEventListener("focusout", look);
		return () => {
			clearTimeout(timer);
			foot.removeEventListener("focusout", look);
		};
	}, [foot, rests, writes]);
	return left;
}

/** What was called up out of the bar is back in it by then. */
const GONE_MS = 260;

/** Whether something in the bar waits for the person; `closed`: what was called up out of it has gone. */
function useDock(closed: () => void): boolean {
	const [waits, setWaits] = useState(false);
	const done = useEffectEvent(closed);
	useEffect(() => {
		const dock = document.querySelector(DOCK);
		if (dock === null) return;
		let open = false;
		let gone: ReturnType<typeof setTimeout> | undefined;
		const look = () => {
			setWaits(dock.querySelector("[data-studio-waiting], [data-studio-up]") !== null);
			const was = open;
			open = dock.querySelector('[aria-expanded="true"]') !== null;
			clearTimeout(gone);
			if (was && !open) gone = setTimeout(done, GONE_MS);
		};
		look();
		const changed = new MutationObserver(look);
		changed.observe(dock, {
			attributes: true,
			attributeFilter: ["aria-expanded", "data-studio-up"],
			childList: true,
			subtree: true,
		});
		return () => {
			clearTimeout(gone);
			changed.disconnect();
		};
	}, []);
	return waits;
}
