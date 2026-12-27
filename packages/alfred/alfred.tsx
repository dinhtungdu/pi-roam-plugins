// Alfred on every page: his face in the bar, and his conversation over what the person is doing. On a desktop it stands at
// the side and stays while they go on; on a phone it is the whole screen, and Back closes it.
import { IconButton } from "@earendil-works/elanor-react";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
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
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useRef, useState } from "react";
import styles from "./alfred.module.css";
import { Bubble } from "./bubble.tsx";
import { type AlfredId, AlfredKind, NAME } from "./contract.ts";
import { Butler, type Mood } from "./face.tsx";
import { Figure } from "./figure.tsx";
import { lookingNow, selectedNow } from "./looking.ts";
import { messages } from "./messages.ts";
import { useMine, useMood, useWords } from "./mine.ts";
import type { OwnFaceProps } from "./own-face.ts";
import { MEMORY } from "./persona.ts";
import { alfredPlugin } from "./plugin.ts";
import { useShown } from "./shown.ts";

export const AskAlfred: Command = {
	id: alfredPlugin.id("ask"),
	title: messages.message("open"),
	icon: SmartToyIcon,
	keys: ["mod+i"],
};

const SHEET = "alfred";

export function Alfred() {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const mine = useMine();
	const session = mine?.data.session ?? "";
	const mood = useMood(session);
	const shown = useShown();
	const sheet = useSheet();
	const [beside, setBeside] = useState(false);
	const [selected, setSelected] = useState("");
	const call = useAction(mine);
	const open = narrow ? sheet.isOpen(SHEET) : beside;
	// On his own page he is there already.
	const atHis = session !== "" && shown === session;
	const close = () => {
		setBeside(false);
		if (sheet.isOpen(SHEET)) sheet.close();
	};
	const toggle = () => {
		if (open) return close();
		setSelected(selectedNow());
		if (narrow) sheet.open(SHEET);
		else setBeside(true);
		if (mine !== undefined) void call.run((ctx) => mine.plain.call({}, ctx));
	};
	useCommand(AskAlfred, mine === undefined || atHis ? undefined : toggle);
	if (mine === undefined) return null;
	return (
		<>
			{session === "" ? null : (
				<Looks
					atHis={atHis}
					open={open}
					selected={selected}
					session={session}
					shown={shown}
					thing={mine.data.thing}
				/>
			)}
			{atHis ? null : (
				<TitleBarItem id={alfredPlugin.id("every-page")}>
					<span className={styles.stand}>
						<IconButton
							aria-expanded={open}
							aria-label={t("open")}
							className={styles.button}
							data-alfred=""
							hierarchy="tertiary"
							onClick={toggle}
							// The press would take the selection he is asked about.
							onPointerDown={(event) => event.preventDefault()}
							title={t("open")}
						>
							<Butler mood={mood} size={24} />
							{mood === "wants" ? <span aria-hidden="true" className={styles.dot} /> : null}
						</IconButton>
						{open ? null : <Calls mood={mood} onPress={toggle} session={session} />}
					</span>
				</TitleBarItem>
			)}
			{open && !atHis
				? createPortal(<Panel close={close} error={call.error} mood={mood} session={session} />, document.body)
				: null}
		</>
	);
}

/** How long he stands there with it. */
const CALLS_MS = 9_000;

/** What he came back with, under his face in the bar for a moment: where his room in the sidebar isn't there to say it. */
function Calls({
	session,
	mood,
	onPress,
}: {
	readonly session: string;
	readonly mood: Mood;
	readonly onPress: () => void;
}) {
	const words = useWords(session);
	const before = useRef(mood);
	const [calls, setCalls] = useState(false);
	useEffect(() => {
		const came = before.current === "working" && (mood === "wants" || mood === "failed");
		before.current = mood;
		const room = document.querySelector("[data-alfred-room]");
		setCalls(came && room?.checkVisibility() !== true);
		if (!came) return;
		const timer = setTimeout(() => setCalls(false), CALLS_MS);
		return () => clearTimeout(timer);
	}, [mood]);
	if (!calls || !words) return null;
	return (
		<button className={styles.calls} data-alfred-calls="" onClick={onPress} type="button">
			<Bubble from="top" words={words} />
		</button>
	);
}

/** Tells him what the person looks at, for as long as he is open; on his own page, nothing. */
function Looks({
	thing,
	session,
	shown,
	atHis,
	open,
	selected,
}: {
	readonly thing: string;
	readonly session: string;
	readonly shown: string;
	readonly atHis: boolean;
	readonly open: boolean;
	readonly selected: string;
}) {
	const hold = useThing(AlfredKind, session as unknown as WorkspaceId, thing as AlfredId, []);
	const show = hold.kind === "ready" ? hold.held.can.show : undefined;
	const { overlap } = useAction(show);
	const page = usePageView();
	const place = useWorkspace((shown || undefined) as WorkspaceId | undefined, INFO);
	const name = place.kind === "ready" ? place.held.data.info.name : "";
	const told = useRef("");
	// biome-ignore lint/correctness/useExhaustiveDependencies: `page` is what changes the address.
	useEffect(() => {
		if (show === undefined || (!open && !atHis)) return;
		const looking = atHis ? null : lookingNow(shown, name, selected);
		const now = JSON.stringify(looking);
		if (now === told.current) return;
		told.current = now;
		void overlap((ctx) => show.look({ looking }, ctx));
	}, [show, open, atHis, shown, name, selected, page, overlap]);
	return null;
}

const INFO = ["info"] as const;

function Panel({
	session,
	mood,
	error,
	close,
}: {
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
			aria-label={t("alfred")}
			className={styles.panel}
			data-alfred-panel=""
			onKeyDown={(event) => {
				if (event.key === "Escape" && !event.defaultPrevented) close();
			}}
			ref={panel}
		>
			<header className={styles.head}>
				<Figure mood={mood} night={false} scale={2} />
				<h2 className={styles.name}>{t("alfred")}</h2>
				{session === "" ? null : <Memory close={close} session={session} />}
				{session === "" ? null : (
					<IconButton aria-label={t("whole")} hierarchy="tertiary" onClick={whole} title={t("whole")}>
						<OpenInFullIcon />
					</IconButton>
				)}
				<IconButton
					aria-label={t("close")}
					data-alfred-close=""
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
function Memory({ session, close }: { readonly session: string; readonly close: () => void }) {
	const { t } = useMessages(messages);
	const listed = useThings(session as unknown as WorkspaceId, { kind: InstructionsKind });
	const his =
		listed.kind === "ready" ? listed.rows.find(({ from, name }) => from === null && name === MEMORY) : undefined;
	if (his === undefined) return null;
	const open = () => {
		close();
		navigate(`/at/w/${session}/t/${his.thing}/settings`);
	};
	return (
		<IconButton
			aria-label={t("memory")}
			data-alfred-memory=""
			hierarchy="tertiary"
			onClick={open}
			title={t("memory")}
		>
			<MenuBookIcon />
		</IconButton>
	);
}

/** His face for Studio, wherever a session's creature stands or a sender is named (`own-face.ts`). */
export function HisFace({ session, sender, mood, size, children }: OwnFaceProps) {
	const his = useMine()?.data.session ?? "";
	const isHis = his !== "" && (session === his || sender === NAME);
	return children(isHis ? <Butler mood={mood} size={size} /> : undefined);
}
