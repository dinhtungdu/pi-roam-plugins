// What is open over the page: a thread at its place, a new one, or the list of all. Beside the place where there is room, from the
// bottom of the screen on a phone.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Composer as ElanorComposer, IconButton, Tooltip } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PartyMention } from "@earendil-works/pi-roam/v1/mentions";
import { ROOT_MAIN, SessionMention, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	CheckIcon,
	CloseIcon,
	HistoryIcon,
	useMessages,
	useMessageText,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { SettingsDetailSheet } from "@earendil-works/pi-roam/v1/web/things";
import { Composer, type ComposerHandle, type ComposerSegment } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type CSSProperties,
	type ReactNode,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { Calls } from "./calls.ts";
import styles from "./comments.module.css";
import type { Anchor, Message, Thread } from "./contract.ts";
import { AgentFace, AuthorFace } from "./face.tsx";
import { MentionAssistant } from "./mention-him.ts";
import { messages } from "./messages.ts";
import { authorName, type NameOf, useAgentNames, wordsFor } from "./names.ts";
import { placeOf } from "./on-board.ts";
import { askedIn, mentionsOf } from "./parts.ts";
import type { Box } from "./probe.ts";
import { titleOf } from "./title.ts";

export type Open =
	| { readonly kind: "all" }
	| { readonly kind: "thread"; readonly id: string }
	| { readonly kind: "new"; readonly key: string; readonly anchor: Anchor; readonly boxes: readonly Box[] };

const WIDTH = 360;
const APART = 8;
/** What stands over a place: its number. */
const PIN = 16;
/** How long a page takes to scroll to a place. */
const SETTLES = 500;
/** The least a thread is worth opening under its place for. */
const ROOM = 320;

export function Panel({
	open,
	boxes,
	threads,
	view,
	sheet,
	isLost,
	workspace,
	calls,
	onOpen,
	onClose,
}: {
	readonly open: Open;
	readonly boxes: readonly Box[] | undefined;
	readonly threads: readonly Thread[];
	readonly view: HTMLElement;
	/** On a phone: whether Pi has the sheet open by now. */
	readonly sheet: boolean | undefined;
	/** Whether a thread's place isn't in this version. */
	readonly isLost: (id: string) => boolean;
	readonly workspace: WorkspaceId;
	readonly calls: Calls | undefined;
	readonly onOpen: (open: Open) => void;
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const { nameOf, known } = useAgentNames(threads, workspace);
	const thread = open.kind === "thread" ? threads.find(({ id }) => id === open.id) : undefined;
	const anchor = open.kind === "new" ? open.anchor : thread?.anchor;
	const key = open.kind === "thread" ? open.id : open.kind === "new" ? open.key : "all";
	const text = useMessageText();
	const title = open.kind === "all" || anchor === undefined ? t("all") : titleOf(anchor, text);
	const style = usePlace(view, boxes, key, sheet !== undefined);
	const body = (
		<section
			aria-label={title}
			className={styles.panel}
			data-comments-panel={open.kind}
			data-sheet={sheet === undefined ? undefined : ""}
			style={style}
		>
			<header className={styles.head}>
				<span className={open.kind === "all" ? styles.headName : styles.quote} data-comments-quote="">
					{title}
				</span>
				{thread === undefined || calls === undefined ? null : (
					<HeadButton
						data-comments-done={thread.done ? "yes" : "no"}
						label={t(thread.done ? "reopen" : "done")}
						onClick={() => {
							void calls.done(thread.id, !thread.done);
							if (!thread.done) onClose();
						}}
					>
						{thread.done ? <HistoryIcon /> : <CheckIcon />}
					</HeadButton>
				)}
				<HeadButton data-comments-close="" label={t("close")} onClick={onClose}>
					<CloseIcon />
				</HeadButton>
			</header>
			{open.kind === "all" ? <All isLost={isLost} nameOf={nameOf} onOpen={onOpen} threads={threads} /> : null}
			{thread === undefined ? null : <Said lost={isLost(thread.id)} nameOf={nameOf} thread={thread} />}
			{open.kind === "all" ||
			calls === undefined ||
			!known ||
			(open.kind === "thread" && thread === undefined) ? null : (
				<Writing
					asks={thread}
					// By where it is written too: "@pi" there is another one.
					draft={`tung.comments/${workspace}/${key}`}
					key={key}
					nameOf={nameOf}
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
	if (sheet === undefined) return body;
	return sheet ? (
		<SettingsDetailSheet heading="content" onClose={onClose} title={title}>
			{body}
		</SettingsDetailSheet>
	) : null;
}

function HeadButton({
	label,
	children,
	...rest
}: {
	readonly label: string;
	readonly onClick: () => void;
	readonly children: ReactNode;
} & Readonly<Record<`data-${string}`, string>>) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					<IconButton aria-label={label} className={styles.headButton} {...rest}>
						{children}
					</IconButton>
				}
			/>
			<Tooltip.Portal>
				<Tooltip.Positioner side="bottom" sideOffset={6}>
					<Tooltip.Popup>{label}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

/** Where it stands: worked out as it opens, so a page that scrolls under it, or grows, doesn't take it along; anew as the view's size changes. */
function usePlace(
	view: HTMLElement,
	boxes: readonly Box[] | undefined,
	key: string,
	inSheet: boolean,
): CSSProperties | undefined {
	const [place, setPlace] = useState<{ readonly key: string; readonly style: CSSProperties }>();
	const now = useRef(boxes);
	const opened = useRef(0);
	now.current = boxes;
	// Once more as its place comes into sight: opened from the list, the page scrolls there first.
	useLayoutEffect(() => {
		if (!inSheet && performance.now() - opened.current < SETTLES) setPlace({ key, style: placeIn(view, boxes) });
	}, [inSheet, key, view, boxes]);
	useLayoutEffect(() => {
		if (inSheet) return;
		const put = () => setPlace({ key, style: placeIn(view, now.current) });
		opened.current = performance.now();
		put();
		const sizes = new ResizeObserver(put);
		sizes.observe(view);
		return () => sizes.disconnect();
	}, [inSheet, key, view]);
	if (inSheet) return undefined;
	// Not hidden: what is hidden takes no focus.
	return place === undefined ? { opacity: 0 } : place.style;
}

/** Under its place where there is room on the screen, else over it, else at the view's end; always within the view's sides. */
function placeIn(view: HTMLElement, boxes: readonly Box[] | undefined): CSSProperties {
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
	const over = at.top + first.y - top - 2 * APART - PIN;
	if (under >= ROOM || under >= over)
		return under >= ROOM / 2
			? { left, top: last.y + last.h + APART, width, maxHeight: under }
			: { left, bottom: at.bottom - bottom + APART, width, maxHeight: bottom - top - 60 };
	return { left, bottom: at.height - first.y + APART + PIN, width, maxHeight: over };
}

const lostOf = (anchor: Anchor) => (placeOf(anchor) === undefined ? "lost" : "erased");

function All({
	threads,
	isLost,
	nameOf,
	onOpen,
}: {
	readonly threads: readonly Thread[];
	readonly isLost: (id: string) => boolean;
	readonly nameOf: NameOf;
	readonly onOpen: (open: Open) => void;
}) {
	const { t } = useMessages(messages);
	const text = useMessageText();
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
						data-done={done ? "" : undefined}
						key={id}
						onClick={() => onOpen({ kind: "thread", id })}
						type="button"
					>
						<span className={styles.rowSays}>{first === undefined ? "" : spoken(first.parts, nameOf)}</span>
						<span className={styles.rowOn}>
							{[
								first?.author.kind === "agent" ? authorName(first, nameOf) : undefined,
								done ? t("isDone") : isLost(id) ? t(lostOf(anchor)) : undefined,
								titleOf(anchor, text),
							]
								.filter(Boolean)
								.join(" · ")}
						</span>
					</button>
				);
			})}
		</div>
	);
}

/** Without the name it begins with. */
const spoken = (parts: Message["parts"], nameOf: NameOf) =>
	wordsFor(typeof parts[0] === "string" ? parts : parts.slice(1), nameOf).trim() || wordsFor(parts, nameOf);

function Said({ thread, lost, nameOf }: { readonly thread: Thread; readonly lost: boolean; readonly nameOf: NameOf }) {
	const { t } = useMessages(messages);
	const list = useRef<HTMLDivElement>(null);
	const count = thread.messages.length;
	// biome-ignore lint/correctness/useExhaustiveDependencies: what is said last shows.
	useLayoutEffect(() => {
		if (list.current !== null) list.current.scrollTop = list.current.scrollHeight;
	}, [count]);
	return (
		<div className={styles.said} data-comments-thread={thread.id} ref={list}>
			{lost ? <p className={styles.note}>{t(lostOf(thread.anchor))}</p> : null}
			{thread.messages.map((message) => (
				<One key={message.id} message={message} nameOf={nameOf} />
			))}
			{thread.waiting.map(({ session, name }) => (
				<div className={styles.one} data-comments-waiting={session} key={session}>
					<AgentFace session={session} working />
					<p className={styles.answers}>{t("answers", nameOf(session, name))}</p>
				</div>
			))}
		</div>
	);
}

function One({ message, nameOf }: { readonly message: Message; readonly nameOf: NameOf }) {
	const { t } = useMessages(messages);
	const { author, parts, at } = message;
	return (
		<article className={styles.one} data-comments-by={author.kind}>
			<AuthorFace author={author} />
			<div className={styles.oneBody}>
				<div className={styles.oneHead}>
					<span className={styles.name}>{authorName(message, nameOf)}</span>
					<time dateTime={new Date(at).toISOString()}>{timeOf(at)}</time>
				</div>
				{parts.length === 0 ? (
					<p className={styles.note}>{t("noAnswer")}</p>
				) : (
					<Markdown text={wordsFor(parts, nameOf)} />
				)}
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
	readonly nameOf: NameOf;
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

function MessageBox({
	where,
	chip,
	draft,
	asks,
	nameOf,
	send,
}: WritingProps & { readonly where: Parameters<typeof Composer>[0]["where"]; readonly chip: SessionId | undefined }) {
	const { t } = useMessages(messages);
	const box = useRef<ComposerHandle>(null);
	const place = useRef<HTMLDivElement>(null);
	/** Whom it asks unless the person takes the name out: whoever was asked last in the thread, at first Pi. */
	const name = (): ComposerSegment | undefined => {
		const last = asks?.messages.findLast(({ author }) => author.kind === "person");
		const first = asks?.messages[0]?.author;
		if (last === undefined) {
			// Whose thread it is, where an agent began it and nobody wrote yet.
			const session = first?.kind === "agent" ? first.session : chip;
			return session === undefined ? undefined : chipOf(session, chip, nameOf(session, first?.name ?? ""));
		}
		const one = mentionsOf(last.parts).find((part) => askedIn([part]).length > 0);
		if (one === undefined) return undefined;
		const [session] = askedIn([one]);
		// "@pi" is who is beside the person who wrote it: from here another may be meant.
		if (session !== undefined && (one.type === PartyMention.name || session === chip))
			return chipOf(session, chip, nameOf(session, one.label));
		// Cast: a mention's subject came as JSON.
		return { ...one, subject: one.subject as never, id: crypto.randomUUID() };
	};
	const field = () => place.current?.querySelector<HTMLElement>("[contenteditable=true],textarea");
	/** Puts the name in where nothing is written: a draft of before has its own. */
	const begin = () => {
		const one = name();
		const written = field()?.innerText.replace(/[\s\u200b\ufeff]/g, "") ?? "";
		if (one !== undefined && written === "") box.current?.insert([one, " "]);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens.
	useEffect(() => {
		begin();
		const element = field();
		if (element == null || matchMedia("(pointer: coarse)").matches) return;
		element.focus();
		// After what a draft of before has.
		getSelection()?.selectAllChildren(element);
		getSelection()?.collapseToEnd();
	}, []);
	const ask = useEffectEvent((who: ComposerSegment) => box.current?.insert([who, " "]));
	const [note] = useState(() => name() === undefined);
	const nobody = useMemo(
		() => (
			<Nobody atOnce={note}>
				{chip !== undefined ? (
					<AskButton name="Pi" onPress={() => ask(chipOf(chip, chip, "Pi"))} />
				) : (
					<MentionAssistant>
						{(him) => (
							<AskButton
								name={him.name}
								// Cast: a mention's subject is JSON.
								onPress={() =>
									ask({ ...him.mention, subject: him.mention.subject as never, id: crypto.randomUUID() })
								}
							/>
						)}
					</MentionAssistant>
				)}
			</Nobody>
		),
		[chip, note],
	);
	return (
		<div className={styles.box} data-comments-box="" ref={place}>
			<Composer
				draft={draft}
				header={nobody}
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

/** The agent of `session` as a mention: "@pi" where it is the one `here`, else by its session's name. */
const chipOf = (session: SessionId, here: SessionId | undefined, name: string): ComposerSegment => ({
	kind: "mention",
	id: crypto.randomUUID(),
	...(session === here
		? { type: PartyMention.name, subject: { kind: "agent", session }, label: "pi" }
		: { type: SessionMention.name, subject: { session }, label: name }),
});

/** Said while the draft names no agent: then it is a note for the people here, and one press asks one after all. */
function Nobody({ atOnce, children }: { readonly atOnce: boolean; readonly children: ReactNode }) {
	const { t } = useMessages(messages);
	// Cast: the box's chips are mentions, as a message has them.
	const asks = ElanorComposer.useValue((value) => askedIn(value as unknown as Message["parts"]).length > 0);
	// Not in the moment between a message sent and the next one's name.
	const [said, setSaid] = useState(atOnce);
	useEffect(() => {
		if (asks) return setSaid(false);
		const timer = setTimeout(() => setSaid(true), RESTS);
		return () => clearTimeout(timer);
	}, [asks]);
	return said ? (
		<p className={styles.nobody} data-comments-nobody="">
			{t("nobody")}
			{children}
		</p>
	) : null;
}
const RESTS = 400;

function AskButton({ name, onPress }: { readonly name: string; readonly onPress: () => void }) {
	const { t } = useMessages(messages);
	return (
		<button className={styles.ask} data-comments-ask={name} onClick={onPress} type="button">
			{t("ask", name)}
		</button>
	);
}

const NO_FILES = ["controls", "suggestions"] as const;
const SLOTS = ["attach", "controls", "suggestions"] as const;
