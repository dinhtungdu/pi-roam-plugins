// Alfred on every page: his face in the bar, and his conversation over what the person is doing. On a desktop it stands at
// the side and stays while they go on; on a phone it is the whole screen, and Back closes it.
import { IconButton } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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
	useHeld,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePageView,
	useSelection,
	useSheet,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useRef, useState } from "react";
import styles from "./alfred.module.css";
import { Awake } from "./awake.ts";
import { type AlfredId, AlfredKind, MyAlfred, NAME } from "./contract.ts";
import { Butler, type Mood } from "./face.tsx";
import { lookingNow, selectedNow } from "./looking.ts";
import { messages } from "./messages.ts";
import type { OwnFaceProps } from "./own-face.ts";
import { MEMORY } from "./persona.ts";
import { alfredPlugin } from "./plugin.ts";

export const AskAlfred: Command = {
	id: alfredPlugin.id("ask"),
	title: messages.message("open"),
	icon: SmartToyIcon,
	keys: ["mod+i"],
};

const MINE = ["session", "thing"] as const;
const SHEET = "alfred";

function useMine() {
	const hold = useHeld(MyAlfred, {}, MINE);
	return hold.kind === "ready" ? hold.held : undefined;
}

function useMood(session: string): Mood {
	const found = useSelection(Awake, { workspace: PI_WORKSPACE, screen: alfredPlugin.id("awake") });
	const row = found.kind === "ready" ? found.rows.find((each) => (each.row as string) === session) : undefined;
	if (row === undefined) return "asleep";
	if (row.attention === "needs-you") return "wants";
	return ({ working: "working", unread: "wants", failed: "failed", idle: "asleep" } as const)[markOf(row)];
}

/** The session the page shows, whichever app draws it. */
function useShown(): string {
	const page = usePageView();
	const last = page.kind === "app" || page.kind === "target" ? page.path.at(-1) : undefined;
	return last?.kind === SessionWorkspace.name ? last.workspace : "";
}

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
				</TitleBarItem>
			)}
			{open && !atHis
				? createPortal(<Panel close={close} error={call.error} mood={mood} session={session} />, document.body)
				: null}
		</>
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
				<Butler mood={mood} size={32} />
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
