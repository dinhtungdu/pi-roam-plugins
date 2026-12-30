// The microphone in every field for longer words, whoever drew it: a comment, an answer, what a coordinator is for. Pi gives
// a plugin no part in such a field, so its row stands right after it in the page and is laid over its foot, where the
// field keeps room for it. What is said goes in as if it had been typed; nothing is sent.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import styles from "./areas.module.css";
import { Bar } from "./bar.tsx";
import { Dropped, Left, Microphone, Nothing } from "./dictate.tsx";
import { messages } from "./messages.ts";
import { NEVER, Recording, SAID_MS, UNDO_MS, WORTH_S } from "./recorder.ts";

/** Elanor's field, but for one that takes code or a key: nobody says those. */
const AREAS =
	'textarea[class*="text-area-module_textarea"]:not([class*="text-area-module_monospace"], [spellcheck="false"], [data-html-widgets-make] *)';

type Place = { readonly key: number; readonly area: HTMLTextAreaElement; readonly host: HTMLElement };
/** On the field's parent, which the row is laid in: a `:has()` asking for it was tried on every element of the page. */
const HOLDS = "data-tung-dictate-area";
const leave = ({ host }: Place) => {
	host.parentElement?.removeAttribute(HOLDS);
	host.remove();
};
let keys = 0;

/** What was said in a field that is gone, by where it is for: it waits there for the next one. */
const kept = new Map<string, Recording>();
/** Those a field on this page has. */
const taken = new Set<string>();

/** Every such field on the page, each with its row. */
export function Areas() {
	const [places, setPlaces] = useState<readonly Place[]>([]);
	useEffect(() => {
		if (navigator.mediaDevices === undefined || !("MediaRecorder" in window)) return;
		let known: readonly Place[] = [];
		const look = () => {
			const areas = [...document.querySelectorAll<HTMLTextAreaElement>(AREAS)];
			const stay = known.filter(({ area }) => areas.includes(area));
			const fresh = areas
				.filter((area) => !known.some((place) => place.area === area))
				.map((area) => {
					const host = document.createElement("div");
					host.className = styles.foot ?? "";
					area.style.setProperty("--tung-rows", String(area.rows));
					area.after(host);
					area.parentElement?.setAttribute(HOLDS, "");
					return { key: keys++, area, host };
				});
			if (fresh.length === 0 && stay.length === known.length) return;
			for (const place of known) if (!stay.includes(place)) leave(place);
			known = [...stay, ...fresh];
			setPlaces(known);
		};
		const page = new MutationObserver(look);
		page.observe(document.body, { childList: true, subtree: true });
		look();
		return () => {
			page.disconnect();
			for (const place of known) leave(place);
		};
	}, []);
	return places.map(({ key, area, host }) => createPortal(<Foot area={area} host={host} />, host, String(key)));
}

const placeOf = (area: HTMLTextAreaElement) =>
	["field", location.pathname, area.ariaLabel ?? area.labels?.[0]?.textContent ?? area.placeholder].join(" ");

/** Puts `text` after all that is written in `area`, for whoever listens there as if it had been typed. */
function write(area: HTMLTextAreaElement, text: string): void {
	const before = area.value;
	const all = `${before}${before === "" || /\s$/.test(before) ? "" : " "}${text}`;
	// React has a setter of its own on the element, and takes what goes through it for no news.
	Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(area, all);
	area.dispatchEvent(new Event("input", { bubbles: true }));
	area.scrollTop = area.scrollHeight;
}

function Foot({ area, host }: Omit<Place, "key">) {
	const { t } = useMessages(messages);
	const [place] = useState(() => placeOf(area));
	const [recording, setRecording] = useState<Recording>();
	const [nothing, setNothing] = useState(false);
	const state = useSyncExternalStore(recording?.subscribe ?? NEVER.subscribe, recording?.read ?? NEVER.read);
	const now = useRef<Recording>(undefined);

	useLayoutEffect(() => {
		const lay = () => {
			host.style.insetBlockStart = `${area.offsetTop + area.offsetHeight - host.offsetHeight}px`;
			host.style.insetInlineStart = `${area.offsetLeft}px`;
			host.style.inlineSize = `${area.offsetWidth}px`;
			area.style.setProperty("--tung-foot", `${host.offsetHeight}px`);
		};
		const sizes = new ResizeObserver(lay);
		for (const each of [area, host, area.parentElement]) if (each !== null) sizes.observe(each);
		lay();
		return () => sizes.disconnect();
	}, [area, host]);

	const take = (next: Recording) => {
		now.current = next;
		taken.add(next.id);
		setRecording(next);
	};
	const found = useEffectEvent((left: Recording | undefined) => {
		const free = now.current === undefined || now.current.read().kind === "over";
		if (left !== undefined && free && !taken.has(left.id)) take(left);
	});
	useEffect(() => {
		let here = true;
		const before = kept.get(place);
		kept.delete(place);
		if (before !== undefined) found(before);
		else void Recording.leftAt(place).then((left) => here && found(left));
		return () => {
			here = false;
			const last = now.current;
			now.current = undefined;
			if (last === undefined) return;
			taken.delete(last.id);
			// No microphone stays on where nobody sees it.
			void last.leave();
			const { kind } = last.read();
			if (kind === "discarded") last.drop();
			else if (kind !== "over") kept.set(place, last);
		};
	}, [place]);
	useEffect(() => {
		if (!nothing) return;
		const timer = setTimeout(() => setNothing(false), SAID_MS);
		return () => clearTimeout(timer);
	}, [nothing]);

	/** Back to the text; on a phone that would raise the keyboard, over what was just written. */
	const back = () => {
		if (!matchMedia("(pointer: coarse)").matches) area.focus();
	};
	const start = () => {
		const before = recording?.read();
		if (before?.kind === "failed" && before.kept) recording?.keep();
		else recording?.drop();
		setNothing(false);
		const next = new Recording(place);
		take(next);
		void next.start();
	};
	const use = async () => {
		if (recording === undefined) return;
		const text = await recording.finish();
		if (text === undefined) return;
		// The field went meanwhile: it waits for the next one.
		if (now.current !== recording) return recording.keep();
		if (text === "") setNothing(true);
		else write(area, text);
		recording.drop();
		back();
	};
	const discard = () => {
		if (recording === undefined) return;
		if (recording.seconds < WORTH_S) recording.drop();
		else {
			void recording.discard();
			setTimeout(() => recording.read().kind === "discarded" && recording.drop(), UNDO_MS);
		}
		back();
	};

	if (recording === undefined || state.kind === "over")
		return (
			<div className={styles.row}>
				{nothing ? <Nothing /> : null}
				<Microphone label={t("dictate")} start={start} />
			</div>
		);
	if (state.kind === "left")
		return (
			<div className={styles.row}>
				<Left discard={discard} seconds={state.seconds} use={() => void use()} />
			</div>
		);
	if (state.kind === "discarded")
		return (
			<div className={styles.row}>
				<Dropped undo={() => recording.keep()} />
				<Microphone label={t("dictate")} start={start} />
			</div>
		);
	return (
		<div className={styles.row}>
			<div>
				<Bar close={() => void recording.leave()} discard={discard} recording={recording} start={start} use={use} />
			</div>
		</div>
	);
}
