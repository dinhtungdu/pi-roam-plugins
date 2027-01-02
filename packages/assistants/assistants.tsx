// The assistants on every page: each one's face in the bar, and his conversation over what the person is doing. On a desktop it
// stands under his face and stays while they go on; on a phone it is a popup out of his face, with the bar at the foot still in use, and Back or a swipe down on its title bar closes it. One is open at a time.
import { IconButton } from "@earendil-works/elanor-react";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	CloseIcon,
	type Command,
	createPortal,
	ErrorLine,
	MenuBookIcon,
	navigate,
	OpenInFullIcon,
	SettingsIcon,
	SmartToyIcon,
	useAction,
	useCommand,
	useMessages,
	useNarrowViewport,
	usePageView,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import { Activity, type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { ALFRED } from "./alfred.ts";
import { Bubble } from "./bubble.tsx";
import type { Character } from "./character.ts";
import { Face, type Mood } from "./face.tsx";
import { Figure } from "./figure.tsx";
import { callers, useMemoryPage } from "./its-acts.tsx";
import { lookingNow, selectedNow } from "./looking.ts";
import { messages } from "./messages.ts";
import { useCast, useHere, useHouse, useMine, useMood, useWords } from "./mine.ts";
import type { OwnFaceProps } from "./own-face.ts";
import { showPermissions } from "./permissions.tsx";
import { EDGE, usePlace, useSide, useThere } from "./place.ts";
import { assistantsPlugin } from "./plugin.ts";
import { usePull } from "./pull.ts";
import { InPopup } from "./quote.tsx";
import { useScreen, useShown } from "./shown.ts";
import { useReadyToWrite } from "./to-write.ts";
import styles from "./window.module.css";

export const Ask: Command = {
	id: assistantsPlugin.id("ask"),
	title: messages.message("ask"),
	icon: SmartToyIcon,
	keys: ["mod+i"],
};

/**
 * One slot in the bar for all of them: the one nearest the app shown (Coffee's barista in Coffee, else Alfred), or the one open.
 * The others are a press away in the popup's title bar (`Others`), and Cmd+I again goes on to the next.
 */
export function Assistants() {
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	const mine = useMine();
	const [beside, setBeside] = useState<string>();
	const cast = useCast();
	const [nearest] = useHere();
	const open = narrow ? cast.find(({ id }) => sheet.isOpen(id))?.id : beside;
	// The one swapped to stands in the slot while his popup is open.
	const [picked, setPicked] = useState<string>();
	const front = cast.find(({ id }) => id === picked) ?? nearest;
	const stand = useRef<HTMLSpanElement>(null);
	const [moods, setMoods] = useState<Readonly<Record<string, Mood>>>({});
	const shut = () => {
		setBeside(undefined);
		if (narrow && open !== undefined) sheet.close();
	};
	const close = () => {
		shut();
		setPicked(undefined);
	};
	const others = cast.filter(({ id }) => id !== front?.id);
	useCommand(
		Ask,
		mine === undefined || front === undefined
			? undefined
			: () => {
					if (open === undefined) return callers.get(front.id)?.();
					const at = cast.findIndex(({ id }) => id === open);
					const next = cast[(at + 1) % cast.length];
					if (next !== undefined && next.id !== open) callers.get(next.id)?.();
				},
	);
	return cast.map((him) => (
		<Assistant
			close={close}
			him={him}
			inSlot={him.id === front?.id}
			key={him.id}
			moods={moods}
			narrow={narrow}
			onMood={(mood) => setMoods((all) => (all[him.id] === mood ? all : { ...all, [him.id]: mood }))}
			onOpen={() => {
				shut();
				setPicked(him.id);
				if (narrow) sheet.open(him.id);
				else setBeside(him.id);
			}}
			open={open === him.id}
			others={others}
			stand={stand}
		/>
	));
}

function Assistant({
	him,
	inSlot,
	narrow,
	open,
	onOpen,
	close,
	stand,
	others,
	moods,
	onMood,
}: {
	readonly him: Character;
	/** He stands in the bar's one slot; the others' popups come out of it too. */
	readonly inSlot: boolean;
	readonly stand: RefObject<HTMLSpanElement | null>;
	/** Those to swap to from his popup, and how each is. */
	readonly others: readonly Character[];
	readonly moods: Readonly<Record<string, Mood>>;
	readonly onMood: (mood: Mood) => void;
	readonly narrow: boolean;
	readonly open: boolean;
	readonly onOpen: () => void;
	readonly close: () => void;
}) {
	const { t } = useMessages(messages);
	const mine = useMine();
	const house = useHouse(him);
	const session = house?.session ?? "";
	const mood = useMood(session);
	const shown = useShown();
	const [selected, setSelected] = useState("");
	const call = useAction(mine);
	// On his own page he is there already.
	const atHis = session !== "" && shown === session;
	const side = useSide(stand);
	useEffect(() => onMood(mood), [mood, onMood]);
	/** Another has news: the slot shows it too. */
	const news = others.some(({ id }) => moods[id] === "wants" || moods[id] === "failed");
	const shows = open && !atHis;
	const { there, gone } = useThere(shows);
	// Expanded, he fills the window and is still the popup over the page.
	const [big, setBig] = useState(false);
	const place = usePlace(stand, side, narrow, there, big);
	// Once called, his popup stays on the page out of sight while it is closed (React's `Activity`: its effects are ended, so
	// it reads nothing and takes no key), and comes back without building his chat anew, which took a phone over half a second.
	const [kept, setKept] = useState(false);
	if (there && !kept) setKept(true);
	// It is drawn out of sight once the page has nothing else to do, so the first call is as quick.
	useEffect(() => {
		if (session === "" || kept) return;
		if (typeof requestIdleCallback !== "function") {
			const timer = setTimeout(() => setKept(true), 3_000);
			return () => clearTimeout(timer);
		}
		const idle = requestIdleCallback(() => setKept(true), { timeout: 5_000 });
		return () => cancelIdleCallback(idle);
	}, [session, kept]);
	const toggle = () => {
		if (atHis) return;
		if (open) return close();
		setSelected(selectedNow());
		// He comes small, as always; expanded he stays until he has gone back into his face.
		setBig(false);
		onOpen();
		if (mine !== undefined) void call.run((ctx) => mine.plain.call({ character: him.id }, ctx));
	};
	// Called from elsewhere (his row on Home), he comes; open already, he stays.
	const calls = useRef(toggle);
	calls.current = () => {
		if (!open) toggle();
	};
	useEffect(() => {
		const call = () => calls.current();
		callers.set(him.id, call);
		return () => {
			if (callers.get(him.id) === call) callers.delete(him.id);
		};
	}, [him.id]);
	if (mine === undefined) return null;
	return (
		<>
			{house === undefined ? null : <Looks atHis={atHis} him={him} open={open} selected={selected} />}
			{/* A phone's bar keeps him: its places stay where they are. */}
			{!inSlot || (atHis && side === "under") ? null : (
				// Alfred's id, as the bar has long known the slot by it.
				<TitleBarItem id={`${assistantsPlugin.id(ALFRED.id)}.every-page`}>
					<span
						className={styles.stand}
						data-side={side}
						data-takes={there && !shows ? "" : undefined}
						ref={stand}
					>
						<IconButton
							aria-current={atHis ? "page" : undefined}
							aria-expanded={open}
							aria-label={t("open", him.name)}
							className={styles.button}
							data-assistant={him.id}
							hierarchy="tertiary"
							onClick={toggle}
							// The press would take the selection he is asked about.
							onPointerDown={(event) => event.preventDefault()}
							title={t("open", him.name)}
						>
							{/* Among a phone's line icons a little smaller: four of its pixels to a dot, so he stays sharp. On a wide
							 * screen as large as the icons beside him: a dot to a pixel. */}
							<Face inBar look={him.look} mood={mood} size={narrow ? 64 / 3 : 16} />
							{mood === "wants" || mood === "failed" ? (
								<span aria-hidden="true" className={styles.dot} data-mood={mood} />
							) : news ? (
								<span aria-hidden="true" className={styles.dot} data-mood="wants" />
							) : null}
						</IconButton>
						{open || atHis ? null : (
							<Calls
								at={stand}
								from={side === "over" ? "bottom" : "top"}
								him={him}
								mood={mood}
								onPress={toggle}
								session={session}
							/>
						)}
					</span>
				</TitleBarItem>
			)}
			{/* On his own page his chat is there already: a second one of it would answer for it. */}
			{kept && !atHis
				? createPortal(
						<Activity mode={there ? "visible" : "hidden"}>
							<div
								className={styles.popup}
								data-goes={shows ? undefined : ""}
								onAnimationEnd={({ target }) => {
									if (!shows && target instanceof Element && target.matches("[data-assistant-panel]")) gone();
								}}
							>
								<button
									aria-label={t("close")}
									className={styles.veil}
									data-assistant-veil=""
									onClick={close}
									style={place?.veil}
									tabIndex={-1}
									type="button"
								/>
								{place?.tail === undefined ? null : (
									<span aria-hidden="true" className={styles.tail} data-side={side} style={place.tail} />
								)}
								<Panel
									big={big}
									close={close}
									error={call.error}
									goes={!shows}
									him={him}
									mood={mood}
									moods={moods}
									others={others}
									place={place?.popup}
									session={session}
									setBig={setBig}
								/>
							</div>
						</Activity>,
						document.body,
					)
				: null}
		</>
	);
}

/** How long he stands there with it. */
const CALLS_MS = 7_000;

/** What he came back with, at his face in the bar for a moment. */
function Calls({
	at,
	from,
	him,
	session,
	mood,
	onPress,
}: {
	readonly at: RefObject<HTMLElement | null>;
	readonly from: "top" | "bottom";
	readonly him: Character;
	readonly session: string;
	readonly mood: Mood;
	readonly onPress: () => void;
}) {
	const words = useWords(him, session);
	const before = useRef(mood);
	const [calls, setCalls] = useState(false);
	useEffect(() => {
		const came = before.current === "working" && (mood === "wants" || mood === "failed");
		before.current = mood;
		setCalls(came);
		if (!came) return;
		const timer = setTimeout(() => setCalls(false), CALLS_MS);
		return () => clearTimeout(timer);
	}, [mood]);
	// He steps back as soon as the person does something else.
	useEffect(() => {
		if (!calls) return;
		const other = ({ target }: PointerEvent) => {
			if (!(target instanceof Element) || target.closest("[data-assistant-calls]") === null) setCalls(false);
		};
		addEventListener("pointerdown", other, true);
		return () => removeEventListener("pointerdown", other, true);
	}, [calls]);
	const box = calls ? at.current?.getBoundingClientRect() : undefined;
	if (!words || box === undefined) return null;
	// Over all of the page: a bar has the page's pane over it.
	const right = Math.max(EDGE, innerWidth - box.right - 4);
	const style =
		from === "bottom" ? { right, bottom: innerHeight - box.top + EDGE } : { right, top: box.bottom + EDGE };
	return createPortal(
		<button className={styles.calls} data-assistant-calls="" onClick={onPress} style={style} type="button">
			<Bubble from={from} words={words} />
		</button>,
		document.body,
	);
}

/** Tells him what the person looks at, for as long as he is open; on his own page, nothing. */
function Looks({
	him,
	atHis,
	open,
	selected,
}: {
	readonly him: Character;
	readonly atHis: boolean;
	readonly open: boolean;
	readonly selected: string;
}) {
	const mine = useMine();
	const look = mine?.plain.look;
	const { overlap } = useAction(mine);
	const page = usePageView();
	const { title, session } = useScreen();
	const told = useRef("");
	// biome-ignore lint/correctness/useExhaustiveDependencies: `page` is what changes the address.
	useEffect(() => {
		if (look === undefined) return;
		// Told anew at each call: another device may have told him of its page meanwhile.
		if (!open && !atHis) {
			told.current = "";
			return;
		}
		const looking = atHis ? null : lookingNow(session, title, selected);
		const now = JSON.stringify(looking);
		if (now === told.current) return;
		told.current = now;
		void overlap((ctx) => look({ character: him.id, looking }, ctx));
	}, [look, him, open, atHis, session, title, selected, page, overlap]);
	return null;
}

function Panel({
	him,
	others,
	moods,
	place,
	session,
	mood,
	error,
	goes,
	close,
	big,
	setBig,
}: {
	readonly him: Character;
	readonly others: readonly Character[];
	readonly moods: Readonly<Record<string, Mood>>;
	readonly big: boolean;
	readonly setBig: (big: boolean) => void;
	readonly place: CSSProperties | undefined;
	readonly session: string;
	readonly mood: Mood;
	readonly error: Parameters<typeof ErrorLine>[0]["text"];
	readonly goes: boolean;
	readonly close: () => void;
}) {
	const { t } = useMessages(messages);
	const panel = useRef<HTMLElement>(null);
	const cares = useHouse(him)?.cares.length ?? 0;
	const shown = useLetter(mood);
	const narrow = useNarrowViewport();
	const pull = usePull(panel, narrow, goes, close);
	useReadyToWrite(panel, session !== "");
	useRoomBeside(panel, big, setBig);
	return (
		<section
			aria-label={him.name}
			className={styles.panel}
			data-assistant-panel=""
			data-big={big ? "" : undefined}
			onKeyDown={(event) => {
				if (event.key === "Escape" && !event.defaultPrevented) close();
			}}
			ref={panel}
			style={place}
		>
			<header className={styles.head} {...pull}>
				<Figure look={him.look} mood={shown} scale={3} />
				<div className={styles.who}>
					<h2 className={styles.name}>{him.name}</h2>
					{cares > 0 ? <p className={styles.cares}>{t("caring", cares)}</p> : null}
				</div>
				{others.map((other) => (
					<IconButton
						aria-label={t("open", other.name)}
						data-assistant-swap={other.id}
						hierarchy="tertiary"
						key={other.id}
						onClick={() => callers.get(other.id)?.()}
						title={t("open", other.name)}
					>
						<Face look={other.look} mood={moods[other.id] ?? "asleep"} size={16} />
					</IconButton>
				))}
				{session === "" ? null : <Memory close={close} him={him} session={session} />}
				{session === "" ? null : (
					<IconButton
						aria-label={t("permissions")}
						data-assistant-settings=""
						hierarchy="tertiary"
						onClick={() => {
							// Closed first: a sheet opens behind his popup.
							close();
							showPermissions(session);
						}}
						title={t("permissions")}
					>
						<SettingsIcon />
					</IconButton>
				)}
				{session === "" ? null : (
					<IconButton
						aria-label={t(big ? "smaller" : "whole")}
						data-assistant-expand=""
						hierarchy="tertiary"
						onClick={() => setBig(!big)}
						title={t(big ? "smaller" : "whole")}
					>
						{big ? <SmallerIcon /> : <OpenInFullIcon />}
					</IconButton>
				)}
				<IconButton
					aria-label={t("close")}
					data-assistant-close=""
					hierarchy="tertiary"
					onClick={close}
					title={t("close")}
				>
					<CloseIcon />
				</IconButton>
			</header>
			<ErrorLine text={error} />
			{/* Expanded on a desktop, the whole message box: there is room for it. */}
			<div className={styles.chat} data-studio-pane="" data-studio-small-chat={big && !narrow ? undefined : ""}>
				{session === "" ? null : (
					<InPopup value={him.id}>
						<SessionFrame session={sessionOf(session as unknown as WorkspaceId)} />
					</InPopup>
				)}
			</div>
		</section>
	);
}

/**
 * A view opened beside his chat (a file, a note: Pi opens them there) gets room: he fills the window while it is open, and
 * goes back to small when it closes, if he was small before. Pi has no way to keep views from opening in a borrowed chat.
 */
function useRoomBeside(panel: RefObject<HTMLElement | null>, big: boolean, setBig: (big: boolean) => void) {
	// He grew for the view; made small by hand while it is open, he stays small until it closes.
	const grew = useRef(false);
	const declined = useRef(false);
	const latest = useRef({ big, setBig });
	latest.current = { big, setBig };
	useEffect(() => {
		const element = panel.current;
		if (element === null) return;
		const look = () => {
			const { big, setBig } = latest.current;
			if (!besideIn(element)) {
				declined.current = false;
				if (grew.current) {
					grew.current = false;
					if (big) setBig(false);
				}
			} else if (!big && !declined.current) {
				grew.current = true;
				setBig(true);
			}
		};
		look();
		const watch = new MutationObserver(look);
		watch.observe(element, { childList: true, subtree: true });
		return () => watch.disconnect();
	}, [panel]);
	useEffect(() => {
		if (big || !grew.current) return;
		grew.current = false;
		declined.current = besideIn(panel.current);
	}, [big, panel]);
}

/** Whether a view shows beside his chat in `element`. */
const besideIn = (element: HTMLElement | null) => element?.querySelector("[data-pane-divider]") != null;

/** Two corners pointing in: the way back from Expand, drawn as Pi's own icons are. */
function SmallerIcon() {
	return (
		<svg aria-hidden="true" fill="none" height="24" viewBox="0 0 24 24" width="24">
			<path
				d="M10 4v6H4M14 20v-6h6M10 10 4 4M14 14l6 6"
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.35"
			/>
		</svg>
	);
}

/** How long he holds out an answer that is read as it comes. */
const LETTER_MS = 5_000;

/** How he is in his popup: an answer counts as read at once there, so he shows the letter for a moment all the same. */
function useLetter(mood: Mood): Mood {
	const before = useRef(mood);
	const [holds, setHolds] = useState(false);
	useEffect(() => {
		const came = mood === "asleep" && before.current !== "asleep" && before.current !== "failed";
		before.current = mood;
		setHolds(came);
		if (!came) return;
		const timer = setTimeout(() => setHolds(false), LETTER_MS);
		return () => clearTimeout(timer);
	}, [mood]);
	return holds && mood === "asleep" ? "wants" : mood;
}

/** The page he keeps on the person: theirs to read and correct. */
function Memory({
	him,
	session,
	close,
}: {
	readonly him: Character;
	readonly session: string;
	readonly close: () => void;
}) {
	const { t } = useMessages(messages);
	const page = useMemoryPage(him, session);
	if (page === undefined) return null;
	const open = () => {
		close();
		navigate(page);
	};
	return (
		<IconButton
			aria-label={t("memory")}
			data-assistant-memory=""
			hierarchy="tertiary"
			onClick={open}
			title={t("memory")}
		>
			<MenuBookIcon />
		</IconButton>
	);
}

/** An assistant's face for Studio, wherever a session's creature stands or a sender is named (`own-face.ts`). */
export function OwnFaces({ session, sender, mood, size, children }: OwnFaceProps) {
	const houses = useMine()?.data.houses ?? [];
	const cast = useCast();
	const him = cast.find(({ id, name }) =>
		houses.some((house) => house.character === id && (house.session === session || name === sender)),
	);
	return children(him === undefined ? undefined : <Face look={him.look} mood={mood} size={size} />);
}
