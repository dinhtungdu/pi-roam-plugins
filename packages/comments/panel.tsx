// What is open over the page: a thread at its place, a new one, or the list of all. Beside the place where there is room, from the
// bottom of the screen on a phone.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { IconButton } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PartyMention } from "@earendil-works/pi-roam/v1/mentions";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { CheckIcon, CloseIcon, HistoryIcon, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { PersonInitial } from "@earendil-works/pi-roam/v1/web/chrome";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { Composer, type ComposerHandle, type ComposerSegment } from "@earendil-works/pi-roam/v1/web/transcript";
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Calls } from "./calls.ts";
import styles from "./comments.module.css";
import type { Anchor, Message, Thread } from "./contract.ts";
import { messages } from "./messages.ts";
import { mentionsOf, wordsOf } from "./parts.ts";
import type { Box } from "./probe.ts";

export type Open =
	| { readonly kind: "all" }
	| { readonly kind: "thread"; readonly id: string }
	| { readonly kind: "new"; readonly key: string; readonly anchor: Anchor; readonly boxes: readonly Box[] };

const WIDTH = 360;
const APART = 8;
/** The least a thread is worth opening under its place for. */
const ROOM = 320;

export function Panel({
	open,
	boxes,
	threads,
	view,
	narrow,
	lost,
	lostOnes,
	workspace,
	calls,
	onOpen,
}: {
	readonly open: Open;
	readonly boxes: readonly Box[] | null | undefined;
	readonly threads: readonly Thread[];
	readonly view: HTMLElement;
	readonly narrow: boolean;
	/** Its place isn't in this version. */
	readonly lost: boolean;
	readonly lostOnes: readonly string[];
	readonly workspace: WorkspaceId;
	readonly calls: Calls | undefined;
	readonly onOpen: (open: Open | undefined) => void;
}) {
	const { t } = useMessages(messages);
	const thread = open.kind === "thread" ? threads.find(({ id }) => id === open.id) : undefined;
	const anchor = open.kind === "new" ? open.anchor : thread?.anchor;
	// Its place at the time it opened: a page that scrolls under it, or grows, doesn't take it along.
	const key = open.kind === "thread" ? open.id : open.kind === "new" ? open.key : "all";
	const [place, setPlace] = useState<{ readonly key: string; readonly style: CSSProperties }>();
	useLayoutEffect(() => {
		if (narrow) return;
		setPlace((now) =>
			now?.key === key && now.style.insetInlineEnd === undefined ? now : { key, style: placeIn(view, boxes) },
		);
	}, [narrow, key, view, boxes]);
	const body = (
		<section
			className={styles.panel}
			data-comments-panel={open.kind}
			data-sheet={narrow ? "" : undefined}
			style={narrow ? undefined : (place?.style ?? { opacity: 0 })}
		>
			<header className={styles.head}>
				{open.kind === "all" ? (
					<span className={styles.headName}>{t("all")}</span>
				) : (
					<span className={styles.quote} data-comments-quote="">
						{anchor?.quote || t("picture")}
					</span>
				)}
				{thread === undefined || calls === undefined ? null : (
					<IconButton
						aria-label={t(thread.done ? "reopen" : "done")}
						data-comments-done={thread.done ? "yes" : "no"}
						onClick={() => {
							void calls.done(thread.id, !thread.done);
							if (!thread.done) onOpen(undefined);
						}}
						title={t(thread.done ? "reopen" : "done")}
					>
						{thread.done ? <HistoryIcon /> : <CheckIcon />}
					</IconButton>
				)}
				<IconButton
					aria-label={t("close")}
					data-comments-close=""
					onClick={() => onOpen(undefined)}
					title={t("close")}
				>
					<CloseIcon />
				</IconButton>
			</header>
			{open.kind === "all" ? <All lost={lostOnes} onOpen={onOpen} threads={threads} /> : null}
			{thread === undefined ? null : <Said lost={lost} thread={thread} />}
			{open.kind === "all" || calls === undefined || (open.kind === "thread" && thread === undefined) ? null : (
				<Writing
					asks={thread}
					draft={`tung.comments/${key}`}
					key={key}
					send={async (parts, context) => {
						if (open.kind === "new")
							onOpen({ kind: "thread", id: await calls.start(open.anchor, parts, context) });
						else await calls.say(open.id, parts, context);
					}}
					workspace={workspace}
				/>
			)}
		</section>
	);
	return narrow ? createPortal(body, document.body) : body;
}

/** Under its place where there is room on the screen, else over it, else at the view's end; always within the view's sides. */
function placeIn(view: HTMLElement, boxes: readonly Box[] | null | undefined): CSSProperties {
	const at = view.getBoundingClientRect();
	const top = Math.max(at.top, 0);
	const bottom = Math.min(at.bottom, window.innerHeight);
	const width = Math.min(WIDTH, at.width - 2 * APART);
	const last = boxes?.at(-1);
	const first = boxes?.[0];
	if (last === undefined || first === undefined)
		return { insetInlineEnd: APART, top: top - at.top + 44, width, maxHeight: bottom - top - 60 };
	const left = Math.max(APART, Math.min(last.x, at.width - width - APART));
	const under = bottom - (at.top + last.y + last.h) - 2 * APART;
	const over = at.top + first.y - top - 2 * APART;
	if (under >= ROOM || under >= over)
		return under >= ROOM / 2
			? { left, top: last.y + last.h + APART, width, maxHeight: under }
			: { left, bottom: at.bottom - bottom + APART, width, maxHeight: bottom - top - 60 };
	return { left, bottom: at.height - first.y + APART, width, maxHeight: over };
}

function All({
	threads,
	lost,
	onOpen,
}: {
	readonly threads: readonly Thread[];
	readonly lost: readonly string[];
	readonly onOpen: (open: Open) => void;
}) {
	const { t } = useMessages(messages);
	const inOrder = useMemo(
		() => [...threads].sort((a, b) => Number(a.done) - Number(b.done) || b.at - a.at),
		[threads],
	);
	if (inOrder.length === 0) return <p className={styles.empty}>{t("none")}</p>;
	return (
		<div className={styles.list}>
			{inOrder.map(({ id, done, messages: said, anchor }) => {
				const first = said[0];
				return (
					<button
						className={styles.row}
						data-comments-row={id}
						key={id}
						onClick={() => onOpen({ kind: "thread", id })}
						type="button"
					>
						<span className={styles.rowSays}>
							{first === undefined ? "" : wordsOf(first.parts).replace(/^@\S+\s+/, "")}
						</span>
						<span className={styles.rowOn}>
							{[done ? t("isDone") : lost.includes(id) ? t("lost") : undefined, anchor.quote || t("picture")]
								.filter(Boolean)
								.join(" · ")}
						</span>
					</button>
				);
			})}
		</div>
	);
}

function Said({ thread, lost }: { readonly thread: Thread; readonly lost: boolean }) {
	const { t } = useMessages(messages);
	const list = useRef<HTMLDivElement>(null);
	const count = thread.messages.length;
	// biome-ignore lint/correctness/useExhaustiveDependencies: what is said last shows.
	useLayoutEffect(() => {
		if (list.current !== null) list.current.scrollTop = list.current.scrollHeight;
	}, [count]);
	return (
		<div className={styles.said} data-comments-thread={thread.id} ref={list}>
			{lost ? <p className={styles.note}>{t("lost")}</p> : null}
			{thread.messages.map((message) => (
				<One key={message.id} message={message} />
			))}
			{thread.waiting.map(({ session, name }) => (
				<p className={styles.note} data-comments-waiting={session} key={session}>
					{t("answers", name)}
				</p>
			))}
		</div>
	);
}

function One({ message }: { readonly message: Message }) {
	const { author, parts, at } = message;
	const name = author.name;
	return (
		<article className={styles.one} data-comments-by={author.kind}>
			<PersonInitial name={name} size="small" />
			<div className={styles.oneBody}>
				<div className={styles.oneHead}>
					<span className={styles.name}>{name}</span>
					<time dateTime={new Date(at).toISOString()}>{timeOf(at)}</time>
				</div>
				<Markdown text={wordsOf(parts)} />
			</div>
		</article>
	);
}

function timeOf(at: number): string {
	const when = new Date(at);
	const lang = document.documentElement.lang || undefined;
	return when.toDateString() === new Date().toDateString()
		? when.toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" })
		: when.toLocaleDateString(lang, { day: "numeric", month: "short" });
}

type Send = (
	parts: Parameters<Parameters<typeof Composer>[0]["send"]>[0],
	context: Parameters<Parameters<typeof Composer>[0]["send"]>[2],
) => Promise<void>;
type WritingProps = {
	readonly workspace: WorkspaceId;
	readonly draft: string;
	readonly asks: Thread | undefined;
	readonly send: Send;
};

const INFO = ["info"] as const;

/** The message box, Pi's own: with files where the page is open in a session, whose folder they go to. */
function Writing(props: WritingProps) {
	const place = useWorkspace(props.workspace, INFO);
	if (place.kind !== "ready") return null;
	return place.held.data.info.kind === SessionWorkspace.name ? (
		<InSession {...props} session={sessionOf(props.workspace)} />
	) : (
		<MessageBox {...props} chip={undefined} where={{ workspace: props.workspace }} />
	);
}

function InSession({ session, ...props }: WritingProps & { readonly session: SessionId }) {
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : ROOT_MAIN;
	const where = useMemo(
		() => ({ workspace: props.workspace, session, conversation }),
		[props.workspace, session, conversation],
	);
	return <MessageBox {...props} chip={session} where={where} />;
}

/** The drafts begun with a name since the page loaded: one is put in once. */
const begun = new Set<string>();

function MessageBox({
	where,
	chip,
	draft,
	asks,
	send,
}: WritingProps & { readonly where: Parameters<typeof Composer>[0]["where"]; readonly chip: SessionId | undefined }) {
	const { t } = useMessages(messages);
	const box = useRef<ComposerHandle>(null);
	const place = useRef<HTMLDivElement>(null);
	/** Whom it asks unless the person takes the name out: whoever was asked last in the thread, at first Pi. */
	const name = (): ComposerSegment | undefined => {
		const last = asks?.messages.findLast(({ author }) => author.kind === "person");
		if (last !== undefined) {
			const one = mentionsOf(last.parts).find(
				({ subject }) => typeof (subject as { session?: unknown } | null)?.session === "string",
			);
			// Cast: a mention's subject came as JSON.
			return one === undefined ? undefined : { ...one, subject: one.subject as never, id: crypto.randomUUID() };
		}
		return chip === undefined
			? undefined
			: {
					kind: "mention",
					id: crypto.randomUUID(),
					type: PartyMention.name,
					subject: { kind: "agent", session: chip },
					label: "pi",
				};
	};
	const begin = () => {
		const one = name();
		if (one !== undefined) box.current?.insert([one, " "]);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens.
	useEffect(() => {
		if (!begun.has(draft)) {
			begun.add(draft);
			box.current?.fill("");
			begin();
		}
		if (!matchMedia("(pointer: coarse)").matches)
			place.current?.querySelector<HTMLElement>("[contenteditable=true],textarea")?.focus();
	}, []);
	return (
		<div className={styles.box} data-comments-box="" ref={place}>
			<Composer
				draft={draft}
				placeholder={t(asks === undefined ? "write" : "reply")}
				ref={box}
				send={async (parts, _how, context) => {
					await send(parts, context);
					begin();
				}}
				slots={chip === undefined ? NO_FILES : SLOTS}
				where={where}
			/>
		</div>
	);
}

const NO_FILES = ["controls", "suggestions"] as const;
const SLOTS = ["attach", "controls", "suggestions"] as const;
