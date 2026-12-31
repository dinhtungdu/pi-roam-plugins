// The layer over the pages on the screen: for each a row of icons at the end of its own bar and, while comments are on, the places
// commented on, with the thread that is open. Nothing of it is in the page: `probe.ts` only says where things are.
import { IconButton } from "@earendil-works/elanor-react";
import {
	ChatBubbleIcon,
	CheckIcon,
	DownloadIcon,
	ForumIcon,
	GroupIcon,
	ManageDialog,
	Menu,
	MoreHorizIcon,
	useHeld,
	useMessages,
	useNarrowViewport,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCalls } from "./calls.ts";
import styles from "./comments.module.css";
import { type Anchor, ThingComments, type Thread } from "./contract.ts";
import { frameProbe } from "./frame-probe.ts";
import { CopyIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import { type Page, pagesNow } from "./pages.ts";
import { type Open, Panel } from "./panel.tsx";
import { type Box, type Probe, probe, type Seen } from "./probe.ts";

/** Every page on the screen, each with its layer. */
export function Layers() {
	const [pages, setPages] = useState<readonly Page[]>([]);
	useEffect(() => {
		let queued = 0;
		const look = () => {
			queued = 0;
			const next = pagesNow();
			setPages((now) =>
				now.length === next.length &&
				now.every(
					(page, at) =>
						page.key === next[at]?.key && page.bar === next[at]?.bar && page.workspace === next[at]?.workspace,
				)
					? now
					: next,
			);
		};
		const soon = () => {
			if (queued === 0) queued = requestAnimationFrame(look);
		};
		const observer = new MutationObserver(soon);
		observer.observe(document.body, { childList: true, subtree: true });
		look();
		return () => {
			observer.disconnect();
			cancelAnimationFrame(queued);
		};
	}, []);
	return pages.map((page) => <Layer key={`${page.key}:${page.workspace}`} page={page} />);
}

/** An element of ours at the end of `parent`, as long as the layer is there. */
function useHostIn(parent: HTMLElement, tag: "div" | "span", mark: string): HTMLElement {
	const host = useMemo(() => {
		const element = document.createElement(tag);
		element.setAttribute(mark, "");
		return element;
	}, [tag, mark]);
	useLayoutEffect(() => {
		parent.append(host);
		return () => host.remove();
	}, [parent, host]);
	return host;
}

const READ = ["threads"] as const;
const NONE: readonly Thread[] = [];
/** How long "Copied" stays. */
const SAID = 1_500;

function Layer({ page }: { readonly page: Page }) {
	const { workspace, thing, view, bar } = page;
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const hold = useHeld(ThingComments, { workspace, thing }, READ);
	const threads = hold.kind === "ready" ? hold.held.data.threads : NONE;
	const calls = useCalls(hold.kind === "ready" ? hold.held.plain : undefined);
	const [on, setOn] = useState(false);
	const [open, setOpen] = useState<Open>();
	const [boxes, setBoxes] = useState<Readonly<Record<string, readonly Box[] | null>>>({});
	const [over, setOver] = useState<Box | null>(null);
	const [offer, setOffer] = useState<{ readonly anchor: Anchor; readonly boxes: readonly Box[] }>();
	const [copied, setCopied] = useState(false);
	const [sharing, setSharing] = useState(false);
	const menu = usePopup();
	const tools = useHostIn(bar, "span", "data-comments-tools");
	const layer = useHostIn(view, "div", "data-comments-layer");
	useLayoutEffect(() => {
		view.setAttribute("data-comments-over", on ? "on" : "");
		return () => view.removeAttribute("data-comments-over");
	}, [view, on]);

	const shown = useMemo(
		() => threads.filter(({ id, done }) => !done || (open?.kind === "thread" && open.id === id)),
		[threads, open],
	);
	const places = useMemo(() => shown.map(({ id, anchor }) => ({ id, anchor })), [shown]);
	const probed = useRef<Probe>(undefined);
	const words = useRef<(text: string) => void>(undefined);
	/** From the page's own measures to the view's, which scrolls with a document and stands still over a widget. */
	const placed = (given: readonly Box[]): Box[] => {
		const at = view.getBoundingClientRect();
		const frame = page.kind === "widget" ? view.querySelector("iframe")?.getBoundingClientRect() : undefined;
		const [dx, dy] = frame === undefined ? [-at.x, -at.y] : [frame.x - at.x, frame.y - at.y];
		return given.map(({ x, y, w, h }) => ({ x: x + dx, y: y + dy, w, h }));
	};
	const heard = useEffectEvent((seen: Seen) => {
		switch (seen.kind) {
			case "places":
				setBoxes(
					Object.fromEntries(
						Object.entries(seen.places).map(([id, given]) => [id, given === null ? null : placed(given)]),
					),
				);
				return;
			case "over":
				setOver(seen.box === null ? null : (placed([seen.box])[0] ?? null));
				return;
			case "marked":
				if (seen.anchor === null) setOffer(undefined);
				else if (seen.touch) setOffer({ anchor: seen.anchor, boxes: placed(seen.boxes) });
				else begin(seen.anchor, placed(seen.boxes));
				return;
			case "pressed":
				if (open !== undefined && open.kind !== "all") return setOpen(undefined);
				begin(seen.anchor, placed(seen.boxes));
				return;
			case "words":
				words.current?.(seen.text);
		}
	});
	const begin = (anchor: Anchor, at: readonly Box[]) => {
		setOffer(undefined);
		setOver(null);
		setOpen({ kind: "new", key: crypto.randomUUID(), anchor, boxes: at });
	};
	const tell = useEffectEvent(() =>
		probed.current?.tell({ kind: "set", on, places: fresh === undefined ? places : [...places, fresh] }),
	);
	const fresh = open?.kind === "new" ? { id: open.key, anchor: open.anchor } : undefined;
	// A document's words are drawn anew as it changes, in an element that stays; a widget's frame is another with each version.
	useEffect(() => {
		const root = view.querySelector<HTMLElement>("[data-markdown-documents-text]");
		const own =
			page.kind === "widget"
				? frameProbe(
						() => view.querySelector("iframe"),
						(seen) => heard(seen),
						() => tell(),
					)
				: root === null
					? undefined
					: probe(root, (seen) => heard(seen));
		probed.current = own;
		tell();
		return () => {
			own?.stop();
			probed.current = undefined;
		};
	}, [view, page.kind]);
	const freshKey = fresh?.id;
	// biome-ignore lint/correctness/useExhaustiveDependencies: told anew as what is followed changes.
	useEffect(() => tell(), [on, places, freshKey]);

	const stop = () => {
		setOn(false);
		setOpen(undefined);
		setOffer(undefined);
		setOver(null);
	};
	useEffect(() => {
		if (!on) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== "Escape" || event.defaultPrevented) return;
			if (open !== undefined) setOpen(undefined);
			else setOn(false);
			event.preventDefault();
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [on, open]);
	const copy = () => {
		words.current = (text) => {
			words.current = undefined;
			void navigator.clipboard?.writeText(text).then(() => {
				setCopied(true);
				setTimeout(() => setCopied(false), SAID);
			});
		};
		probed.current?.tell({ kind: "words" });
	};
	const download = async () => {
		const file = await calls?.file();
		if (file == null) return;
		const url = URL.createObjectURL(new Blob([file.text], { type: `${file.type};charset=utf-8` }));
		const link = document.createElement("a");
		link.href = url;
		link.download = file.name;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	};
	if (hold.kind === "loading" || hold.kind === "unavailable") return null;
	const count = threads.filter(({ done }) => !done).length;
	const frame = page.kind === "widget" ? view.querySelector("iframe") : null;
	const size: CSSProperties =
		frame === null
			? { inset: 0 }
			: { left: frame.offsetLeft, top: frame.offsetTop, width: frame.offsetWidth, height: frame.offsetHeight };
	/** A box of the view's, in the marks' own place over the page. */
	const within = ({ x, y, w, h }: Box): CSSProperties => ({
		left: x - (frame?.offsetLeft ?? 0),
		top: y - (frame?.offsetTop ?? 0),
		width: w,
		height: h,
	});
	const at =
		open === undefined || open.kind === "all"
			? undefined
			: (boxes[open.kind === "new" ? open.key : open.id] ?? (open.kind === "new" ? open.boxes : undefined));
	return (
		<>
			{createPortal(
				<span className={styles.tools}>
					<IconButton
						aria-label={t(on ? "stop" : "comment")}
						aria-pressed={on}
						className={on ? styles.on : undefined}
						data-comments-mode={on ? "on" : "off"}
						onClick={() => (on ? stop() : setOn(true))}
						title={t(on ? "stop" : "comment")}
					>
						<ChatBubbleIcon />
						{count === 0 ? null : (
							<span className={styles.count} data-comments-count={count}>
								{count}
							</span>
						)}
					</IconButton>
					<IconButton
						aria-label={t(copied ? "copied" : "copy")}
						data-comments-copy=""
						onClick={copy}
						title={t(copied ? "copied" : "copy")}
					>
						{copied ? <CheckIcon /> : <CopyIcon />}
					</IconButton>
					<IconButton
						aria-label={t("download")}
						data-comments-download=""
						onClick={() => void download()}
						title={t("download")}
					>
						<DownloadIcon />
					</IconButton>
					<Menu.Root popup={menu}>
						<Menu.Trigger
							render={
								<IconButton aria-label={t("more")} data-comments-more="" title={t("more")}>
									<MoreHorizIcon />
								</IconButton>
							}
						/>
						<Menu.Portal>
							<Menu.Positioner align="end" sideOffset={6}>
								<Menu.Popup>
									<Menu.Item
										data-comments-all=""
										onClick={() => {
											setOn(true);
											setOpen({ kind: "all" });
										}}
									>
										<ForumIcon />
										{t("all")}
									</Menu.Item>
									<Menu.Item onClick={() => setSharing(true)}>
										<GroupIcon />
										{t("share")}
									</Menu.Item>
								</Menu.Popup>
							</Menu.Positioner>
						</Menu.Portal>
					</Menu.Root>
				</span>,
				tools,
			)}
			{sharing ? <ManageDialog onClose={() => setSharing(false)} thing={thing} workspace={workspace} /> : null}
			{!on
				? null
				: createPortal(
						<>
							<div className={styles.marks} style={size}>
								{over === null || open !== undefined ? null : (
									<div className={styles.over} style={within(over)} />
								)}
								{open?.kind === "new"
									? (at ?? []).map((box) => (
											<div
												className={styles.mark}
												data-now=""
												key={`${box.x}:${box.y}`}
												style={within(box)}
											/>
										))
									: null}
								{shown.map((thread) => {
									const found = boxes[thread.id];
									const last = found?.at(-1);
									if (found == null || last === undefined) return null;
									const now = open?.kind === "thread" && open.id === thread.id;
									const words = thread.anchor.kind === "words";
									const { left, top } = within(last);
									return (
										<div data-comments-place={thread.id} key={thread.id}>
											{found.map((box) => (
												<div
													className={styles.mark}
													data-now={now ? "" : undefined}
													key={`${box.x}:${box.y}`}
													style={within(box)}
												/>
											))}
											<button
												aria-label={thread.anchor.quote || t("picture")}
												className={styles.pin}
												data-now={now ? "" : undefined}
												onClick={() => setOpen(now ? undefined : { kind: "thread", id: thread.id })}
												style={{
													left: `min(100% - 28px, ${(left as number) + last.w - (words ? 4 : 14)}px)`,
													top: Math.max(2, (top as number) - 14),
												}}
												type="button"
											>
												{thread.messages.length}
											</button>
										</div>
									);
								})}
								{offer === undefined ? null : (
									<button
										className={styles.offer}
										data-comments-offer=""
										onClick={() => begin(offer.anchor, offer.boxes)}
										style={{
											top:
												((within(offer.boxes.at(-1) as Box).top as number) ?? 0) +
												(offer.boxes.at(-1)?.h ?? 0) +
												8,
										}}
										type="button"
									>
										{t("comment")}
									</button>
								)}
							</div>
							{open === undefined && threads.length === 0 ? (
								<div className={styles.hint}>{t("hint")}</div>
							) : null}
							{open === undefined ? null : (
								<Panel
									boxes={at}
									calls={calls}
									lost={open.kind === "thread" && boxes[open.id] === null}
									lostOnes={Object.keys(boxes).filter((id) => boxes[id] === null)}
									narrow={narrow}
									onOpen={(next) => {
										setOpen(next);
										if (next?.kind === "thread") probed.current?.tell({ kind: "go", id: next.id });
									}}
									open={open}
									threads={threads}
									view={view}
									workspace={workspace}
								/>
							)}
						</>,
						layer,
					)}
		</>
	);
}
