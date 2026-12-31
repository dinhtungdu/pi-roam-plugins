// The layer over an open page: while comments are on, the places commented on, with the thread that is open. Its button stands in the
// page's row of icons. Nothing of it is in the page: `probe.ts` only says where things are.
import {
	ChatBubbleIcon,
	useHeld,
	useMessages,
	useMessageText,
	useNarrowViewport,
	useSheet,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import {
	type ComponentProps,
	type CSSProperties,
	Fragment,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { boardProbe } from "./board-probe.ts";
import { useCalls } from "./calls.ts";
import styles from "./comments.module.css";
import { type Anchor, ThingComments, type Thread } from "./contract.ts";
import { frameProbe } from "./frame-probe.ts";
import { messages } from "./messages.ts";
import type { PageButton, PageTool } from "./page-tools.ts";
import { type Open, Panel } from "./panel.tsx";
import { type Box, type Probe, probe, type Seen } from "./probe.ts";
import { titleOf } from "./title.ts";

const READ = ["threads"] as const;
const NONE: readonly Thread[] = [];
const NO_BUTTONS: readonly PageButton[] = [];
const SHEET = "comments";

/** What the probe says of the page: where each place is, what the pointer is over, words marked with a finger. */
type InPage = {
	readonly boxes: Readonly<Record<string, readonly Box[] | null>>;
	readonly over: Box | null;
	readonly offer: { readonly anchor: Anchor; readonly boxes: readonly Box[] } | undefined;
};
const NOTHING: InPage = { boxes: {}, over: null, offer: undefined };

export function Comments({ page, onButtons }: ComponentProps<PageTool>) {
	const { workspace, thing, view } = page;
	const { t } = useMessages(messages);
	const text = useMessageText();
	const narrow = useNarrowViewport();
	const hold = useHeld(ThingComments, { workspace, thing }, READ);
	const threads = hold.kind === "ready" ? hold.held.data.threads : NONE;
	const calls = useCalls(hold.kind === "ready" ? hold.held.plain : undefined);
	const [on, setOn] = useState(false);
	const [open, setOpen] = useState<Open>();
	const [inPage, setInPage] = useState(NOTHING);
	const layer = useMemo(() => {
		const element = document.createElement("div");
		element.setAttribute("data-comments-layer", "");
		return element;
	}, []);
	useLayoutEffect(() => {
		// What lies over it is placed in it; a view placed already stays as it is.
		const own = view.style.position;
		if (getComputedStyle(view).position === "static") view.style.position = "relative";
		view.append(layer);
		return () => {
			layer.remove();
			view.style.position = own;
		};
	}, [view, layer]);
	useLayoutEffect(() => {
		view.setAttribute("data-comments-over", on ? "on" : "");
		return () => view.removeAttribute("data-comments-over");
	}, [view, on]);

	const shown = useMemo(
		() => threads.filter(({ id, done }) => !done || (open?.kind === "thread" && open.id === id)),
		[threads, open],
	);
	const fresh = open?.kind === "new" ? open : undefined;
	const places = useMemo(
		() =>
			[...shown, ...(fresh === undefined ? [] : [{ id: fresh.key, anchor: fresh.anchor }])].map(
				({ id, anchor }) => ({ id, anchor }),
			),
		[shown, fresh],
	);
	const probed = useRef<Probe>(undefined);
	/** From the page's own measures to the view's, which scrolls with a document and stands still over a widget. */
	const placed = (given: readonly Box[]): Box[] => {
		const at = view.getBoundingClientRect();
		const frame = page.kind === "frame" ? page.page()?.getBoundingClientRect() : undefined;
		const [dx, dy] = frame === undefined ? [-at.x, -at.y] : [frame.x - at.x, frame.y - at.y];
		return given.map(({ x, y, w, h }) => ({ x: x + dx, y: y + dy, w, h }));
	};
	const show = (next: Open | undefined) => {
		setOpen(next);
		setInPage((now) => ({ ...now, over: null, offer: undefined }));
	};
	const begin = (anchor: Anchor, boxes: readonly Box[]) =>
		show({ kind: "new", key: crypto.randomUUID(), anchor, boxes });
	const heard = useEffectEvent((seen: Seen) => {
		switch (seen.kind) {
			case "places": {
				const boxes = Object.fromEntries(
					Object.entries(seen.places).map(([id, given]) => [id, given === null ? null : placed(given)]),
				);
				return setInPage((now) => ({ ...now, boxes }));
			}
			case "over":
				return setInPage((now) => ({ ...now, over: seen.box === null ? null : (placed([seen.box])[0] ?? null) }));
			case "marked": {
				const { anchor, touch } = seen;
				const boxes = placed(seen.boxes);
				if (anchor !== null && !touch) return begin(anchor, boxes);
				return setInPage((now) => ({ ...now, offer: anchor === null ? undefined : { anchor, boxes } }));
			}
			case "pressed":
				// The first press beside what is open only closes that.
				return open === undefined ? begin(seen.anchor, placed(seen.boxes)) : show(undefined);
			case "nothing":
				return show(undefined);
		}
	});
	const tell = useEffectEvent(() => probed.current?.tell({ kind: "set", on, places }));
	const back = useEffectEvent(() => {
		if (open !== undefined) show(undefined);
		else setOn(false);
		view.querySelector<HTMLElement>("[data-page-button=comment]")?.focus();
	});
	// A document's words are drawn anew as it changes, in an element that stays; a widget's frame is another with each version.
	useEffect(() => {
		const element = page.page();
		const own =
			page.kind === "frame"
				? frameProbe(
						() => page.page() as HTMLIFrameElement | null,
						(seen) => heard(seen),
						() => tell(),
						() => back(),
					)
				: element === null
					? undefined
					: isBoard(element)
						? boardProbe(element, (seen) => heard(seen))
						: probe(element, (seen) => heard(seen));
		probed.current = own;
		tell();
		return () => {
			own?.stop();
			probed.current = undefined;
		};
	}, [page]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: told anew as what is followed changes.
	useEffect(() => tell(), [on, places]);
	// The place that opened stands in sight: over the sheet on a phone.
	const opened = open?.kind === "new" ? open.key : open?.kind === "thread" ? open.id : undefined;
	useEffect(() => {
		if (opened !== undefined) probed.current?.tell({ kind: "go", id: opened, high: narrow });
	}, [opened, narrow]);

	useEffect(() => {
		if (!on) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			event.preventDefault();
			back();
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [on]);

	// On a phone it is one of Pi's sheets, which Back closes.
	const sheet = useSheet();
	const isOpen = open !== undefined;
	useEffect(() => {
		if (narrow && isOpen) sheet.open(SHEET, { ended: () => setOpen(undefined) });
		else if (sheet.isOpen(SHEET)) sheet.close();
	}, [narrow, isOpen, sheet]);

	const mode = useEffectEvent(() => {
		if (on) show(undefined);
		setOn(!on);
	});
	const all = useEffectEvent(() => {
		setOn(true);
		show({ kind: "all" });
	});
	const there = hold.kind === "ready";
	const count = threads.filter(({ done }) => !done).length;
	useEffect(() => {
		onButtons(
			there
				? [
						{
							id: "comment",
							label: t(on ? "stop" : "comment"),
							Icon: ChatBubbleIcon,
							place: "row",
							on,
							count,
							onPress: () => mode(),
						},
						{ id: "all-comments", label: t("all"), Icon: ViewAgendaIcon, place: "more", onPress: () => all() },
					]
				: NO_BUTTONS,
		);
	}, [onButtons, there, on, count, t]);
	if (!there || !on) return null;

	const { boxes, over, offer } = inPage;
	const element = page.page();
	/** What the page scrolls or moves in, and past whose edges no mark goes. */
	const frame = page.kind === "frame" ? element : isBoard(element) ? element.parentElement : null;
	const size: CSSProperties =
		frame === null
			? { inset: 0 }
			: { left: frame.offsetLeft, top: frame.offsetTop, width: frame.offsetWidth, height: frame.offsetHeight };
	/** Where a box of the view's is in the marks' own place over the page. */
	const within = ({ x, y }: Box) => ({ left: x - (frame?.offsetLeft ?? 0), top: y - (frame?.offsetTop ?? 0) });
	const mark = (box: Box, now: boolean) =>
		// An empty spot has no size: a dot stands there until its comment has its number.
		box.w === 0 ? (
			now && fresh !== undefined ? (
				<div className={styles.dot} key="spot" style={within(box)} />
			) : null
		) : (
			<div
				className={styles.mark}
				data-now={now ? "" : undefined}
				key={`${box.x}:${box.y}`}
				style={{ ...within(box), width: box.w, height: box.h }}
			/>
		);
	const at = opened === undefined ? undefined : (boxes[opened] ?? fresh?.boxes);
	const offered = offer?.boxes.at(-1);
	const isLost = (id: string) => boxes[id] === null;
	const panel =
		open === undefined ? null : (
			<Panel
				boxes={at}
				calls={calls}
				isLost={isLost}
				onClose={() => show(undefined)}
				onOpen={show}
				open={open}
				sheet={narrow ? sheet.isOpen(SHEET) : undefined}
				threads={threads}
				view={view}
				workspace={workspace}
			/>
		);
	return createPortal(
		<>
			<div className={styles.marks} style={size}>
				{over === null || open !== undefined ? null : (
					<div className={styles.over} style={{ ...within(over), width: over.w, height: over.h }} />
				)}
				{fresh === undefined ? null : (at ?? []).map((box) => mark(box, true))}
				{shown.map(({ id }) => {
					const now = open?.kind === "thread" && open.id === id;
					return <Fragment key={id}>{(boxes[id] ?? []).map((box) => mark(box, now))}</Fragment>;
				})}
				{pinsOf(shown, boxes, frame).map(({ thread: { id, anchor, messages: said }, x, y }) => {
					const now = open?.kind === "thread" && open.id === id;
					return (
						<button
							aria-expanded={now}
							aria-label={t("thread", said.length, titleOf(anchor, text))}
							className={styles.pin}
							data-comments-place={id}
							key={id}
							onClick={() => show(now ? undefined : { kind: "thread", id })}
							style={{ left: `clamp(0px, ${x}px, 100% - ${PIN}px)`, top: Math.max(0, y) }}
							type="button"
						>
							{said.length}
						</button>
					);
				})}
				{offer === undefined || offered === undefined ? null : (
					<button
						className={styles.offer}
						data-comments-offer=""
						onClick={() => begin(offer.anchor, offer.boxes)}
						style={{ top: `min(100% - 60px, ${within(offered).top + offered.h}px + 32px)` }}
						type="button"
					>
						<ChatBubbleIcon />
						{t("comment")}
					</button>
				)}
			</div>
			{open === undefined && offer === undefined && threads.length === 0 ? (
				<div className={styles.hint}>{t("hint")}</div>
			) : null}
			{panel}
		</>,
		layer,
	);
}

const PIN = 20;

const isBoard = (element: Element | null): element is Element & SVGSVGElement => element instanceof SVGSVGElement;

type Pin = { readonly thread: Thread; readonly x: number; readonly y: number };

/** Where the threads' numbers stand: at the end of their places, over the words; those at one spot side by side. None for a place out of sight. */
function pinsOf(threads: readonly Thread[], boxes: InPage["boxes"], frame: HTMLElement | null): readonly Pin[] {
	const pins: Pin[] = [];
	for (const thread of threads) {
		const last = boxes[thread.id]?.at(-1);
		if (last === undefined) continue;
		const left = last.x - (frame?.offsetLeft ?? 0);
		const top = last.y - (frame?.offsetTop ?? 0);
		if (frame !== null && (top + last.h < 0 || top > frame.offsetHeight)) continue;
		const inWords = thread.anchor.kind === "words";
		const y = top - (inWords ? PIN - 4 : PIN / 2);
		let x = left + last.w - (inWords ? 4 : PIN / 2);
		while (pins.some((pin) => Math.abs(pin.y - y) < PIN && Math.abs(pin.x - x) < PIN)) x -= PIN + 4;
		pins.push({ thread, x, y });
	}
	return pins;
}
