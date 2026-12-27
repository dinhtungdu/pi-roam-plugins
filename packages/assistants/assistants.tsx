// The assistants on every page: each one's face in the bar, and his conversation over what the person is doing. On a desktop it
// stands under his face and stays while they go on; on a phone it is a popup out of his face, with the bar at the foot still in use, and Back closes it. One is open at a time.
import { IconButton } from "@earendil-works/elanor-react";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	CloseIcon,
	type Command,
	createPortal,
	ErrorLine,
	MenuBookIcon,
	navigate,
	OpenInFullIcon,
	SmartToyIcon,
	useAction,
	useCommand,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePageView,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { Bubble } from "./bubble.tsx";
import { CAST } from "./cast.ts";
import type { Character } from "./character.ts";
import { Face, type Mood } from "./face.tsx";
import { Figure } from "./figure.tsx";
import { useMemoryPage } from "./its-acts.tsx";
import { lookingNow, selectedNow } from "./looking.ts";
import { messages } from "./messages.ts";
import { useHouse, useMine, useMood, useWords } from "./mine.ts";
import type { OwnFaceProps } from "./own-face.ts";
import { EDGE, usePlace, useSide, useThere } from "./place.ts";
import { assistantsPlugin } from "./plugin.ts";
import { useShown } from "./shown.ts";
import styles from "./window.module.css";

export const Ask: Command = {
	id: assistantsPlugin.id("ask"),
	title: messages.message("ask"),
	icon: SmartToyIcon,
	keys: ["mod+i"],
};

export function Assistants() {
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	const [beside, setBeside] = useState<string>();
	const open = narrow ? CAST.find(({ id }) => sheet.isOpen(id))?.id : beside;
	const close = () => {
		setBeside(undefined);
		if (narrow && open !== undefined) sheet.close();
	};
	return CAST.map((him, at) => (
		<Assistant
			close={close}
			him={him}
			isFirst={at === 0}
			key={him.id}
			onOpen={() => {
				close();
				if (narrow) sheet.open(him.id);
				else setBeside(him.id);
			}}
			narrow={narrow}
			open={open === him.id}
		/>
	));
}

function Assistant({
	him,
	isFirst,
	narrow,
	open,
	onOpen,
	close,
}: {
	readonly him: Character;
	/** A key calls him. */
	readonly isFirst: boolean;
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
	const stand = useRef<HTMLSpanElement>(null);
	const side = useSide(stand);
	const shows = open && !atHis;
	const { there, gone } = useThere(shows);
	const place = usePlace(stand, side, narrow, there);
	const toggle = () => {
		if (atHis) return;
		if (open) return close();
		setSelected(selectedNow());
		onOpen();
		if (mine !== undefined) void call.run((ctx) => mine.plain.call({ character: him.id }, ctx));
	};
	useCommand(Ask, isFirst && mine !== undefined && !atHis ? toggle : undefined);
	if (mine === undefined) return null;
	return (
		<>
			{house === undefined ? null : <Looks atHis={atHis} him={him} open={open} selected={selected} shown={shown} />}
			{/* A phone's bar keeps him: its places stay where they are. */}
			{atHis && side === "under" ? null : (
				<TitleBarItem id={`${assistantsPlugin.id(him.id)}.every-page`}>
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
							<Face look={him.look} mood={mood} size={side === "over" ? 32 : 24} />
							{mood === "wants" ? <span aria-hidden="true" className={styles.dot} /> : null}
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
			{there
				? createPortal(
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
								close={close}
								error={call.error}
								him={him}
								mood={mood}
								place={place?.popup}
								session={session}
							/>
						</div>,
						document.body,
					)
				: null}
		</>
	);
}

/** How long he stands there with it. */
const CALLS_MS = 7_000;

/** What he came back with, under his face in the bar for a moment: where his room in the sidebar isn't there to say it. */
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
		const room = document.querySelector("[data-assistant-room]");
		setCalls(came && room?.checkVisibility() !== true);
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
	shown,
	atHis,
	open,
	selected,
}: {
	readonly him: Character;
	readonly shown: string;
	readonly atHis: boolean;
	readonly open: boolean;
	readonly selected: string;
}) {
	const mine = useMine();
	const look = mine?.plain.look;
	const { overlap } = useAction(mine);
	const page = usePageView();
	const place = useWorkspace((shown || undefined) as WorkspaceId | undefined, INFO);
	const name = place.kind === "ready" ? place.held.data.info.name : "";
	const told = useRef("");
	// biome-ignore lint/correctness/useExhaustiveDependencies: `page` is what changes the address.
	useEffect(() => {
		if (look === undefined || (!open && !atHis)) return;
		const looking = atHis ? null : lookingNow(shown, name, selected);
		const now = JSON.stringify(looking);
		if (now === told.current) return;
		told.current = now;
		void overlap((ctx) => look({ character: him.id, looking }, ctx));
	}, [look, him, open, atHis, shown, name, selected, page, overlap]);
	return null;
}

const INFO = ["info"] as const;

function Panel({
	him,
	place,
	session,
	mood,
	error,
	close,
}: {
	readonly him: Character;
	readonly place: CSSProperties | undefined;
	readonly session: string;
	readonly mood: Mood;
	readonly error: Parameters<typeof ErrorLine>[0]["text"];
	readonly close: () => void;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const panel = useRef<HTMLElement>(null);
	const whole = () => {
		close();
		links.open({ kind: "workspace", workspace: session as unknown as WorkspaceId }, { kind: "app", app: CodingApp });
	};
	// He is called to be asked: the cursor is in his box as soon as there is one.
	useEffect(() => {
		const find = () => panel.current?.querySelector<HTMLElement>("[data-message]");
		const seen = new MutationObserver(() => {
			const box = find();
			if (!box) return;
			seen.disconnect();
			box.focus({ preventScroll: true });
		});
		if (session !== "" && panel.current !== null && matchMedia("(pointer: fine)").matches)
			seen.observe(panel.current, { childList: true, subtree: true });
		return () => seen.disconnect();
	}, [session]);
	return (
		<section
			aria-label={him.name}
			className={styles.panel}
			data-assistant-panel=""
			onKeyDown={(event) => {
				if (event.key === "Escape" && !event.defaultPrevented) close();
			}}
			ref={panel}
			style={place}
		>
			<header className={styles.head}>
				<Figure look={him.look} mood={mood} night={false} scale={2} />
				<h2 className={styles.name}>{him.name}</h2>
				{session === "" ? null : <Memory close={close} him={him} session={session} />}
				{session === "" ? null : (
					<IconButton aria-label={t("whole")} hierarchy="tertiary" onClick={whole} title={t("whole")}>
						<OpenInFullIcon />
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
			<div className={styles.chat} data-studio-pane="">
				{session === "" ? null : <SessionFrame session={sessionOf(session as unknown as WorkspaceId)} />}
			</div>
		</section>
	);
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
	const him = CAST.find(({ id, name }) =>
		houses.some((house) => house.character === id && (house.session === session || name === sender)),
	);
	return children(him === undefined ? undefined : <Face look={him.look} mood={mood} size={size} />);
}
