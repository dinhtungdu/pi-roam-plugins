// A phone's bar at its foot, for going quickly between what matters: Home under the Pi mark, the apps, and the Inbox with
// how many wait in it. Each by its character (`hanging.tsx`) or its icon alone and low, as it is under every page. The ends stay; between them the apps go
// along under the finger once there are more than fit. What is seldom needed is the person's menu at the head (`bar.tsx`).
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	Components,
	homePath,
	navigate,
	useCommand,
	useLinkHref,
	useMessages,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import type { TitleBarEntry } from "@earendil-works/pi-roam/v1/web/chrome";
import {
	type ComponentType,
	type CSSProperties,
	type MouseEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { GoHome } from "./commands.ts";
import styles from "./dock.module.css";
import { CAST } from "./dock-cast.ts";
import { DOCK_CHARACTERS, type DockCharacter } from "./dock-character.ts";
import { useGlobals } from "./globals.ts";
import { Hanging } from "./hanging.tsx";
import { messages } from "./messages.ts";
import { StudioHome } from "./plugin.ts";
import { useSwitch } from "./switch.ts";

type Place = {
	readonly id: string;
	readonly label: string;
	readonly waiting?: number;
	readonly Icon: ComponentType;
	readonly href: string;
	readonly now: boolean;
	readonly mark: Readonly<Record<`data-${string}`, string>>;
	/** What a press does where it is shown already. */
	readonly again: () => void;
};

/** `stands`: what other plugins have on every page (README, "For other plugins"), after all places: a press on one leads nowhere. */
export function Dock({ stands }: { readonly stands: readonly TitleBarEntry[] }) {
	const { t } = useMessages(messages);
	const { apps, toggle } = useSwitch();
	const href = useLinkHref();
	const inbox = useGlobals().find((each) => each.id === "inbox");
	const list = useRef<HTMLDivElement>(null);
	const lit = useLit();
	useCommand(GoHome, toggle);
	const places = apps.map(({ id, title, Icon, href, now }) => ({
		id,
		label: title,
		Icon,
		href,
		now,
		mark: { "data-studio-app": id },
		again: id === CodingApp ? openList : id === StudioHome ? toTop : () => navigate(homePath([], id)),
	}));
	const home = places.find((place) => place.id === StudioHome);
	const between = places.filter((place) => place !== home);
	const now = between.find((place) => place.now)?.id;
	// The app shown is in sight.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `now` is what moves it.
	useEffect(() => {
		const root = list.current;
		const cell = root?.querySelector<HTMLElement>("[aria-current]");
		if (root === null || cell === null || cell === undefined) return;
		const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
		const middle = cell.offsetLeft + cell.offsetWidth / 2 - root.clientWidth / 2;
		root.scrollTo({ left: middle, behavior: still ? "auto" : "smooth" });
	}, [now, between.length]);
	// Who hangs in the bar looks at the one shown.
	const hrefs = [home?.href, ...between.map((place) => place.href), inbox && href(inbox.path)];
	const seen = hrefs.indexOf(lit.on ?? (inbox?.now ? href(inbox.path) : places.find((place) => place.now)?.href));
	const look = (at: string) => (seen < 0 ? 0 : Math.sign(seen - hrefs.indexOf(at)));
	const cells: CSSProperties & Record<`--${string}`, number> = { "--places": between.length + 2 + stands.length };
	return (
		<nav aria-label={t("goTo")} className={styles.dock} data-studio-dock="" style={cells}>
			{home === undefined ? null : <Tab lit={lit} look={look(home.href)} place={home} />}
			<div className={styles.apps} data-studio-dock-apps="" ref={list}>
				{between.map((place) => (
					<Tab key={place.id} lit={lit} look={look(place.href)} place={place} />
				))}
			</div>
			{inbox === undefined ? null : (
				<Tab
					lit={lit}
					look={look(href(inbox.path))}
					place={{ ...inbox, href: href(inbox.path), mark: { "data-studio-global": inbox.id }, again: toTop }}
				/>
			)}
			{stands.map(({ id, node }) => (
				<div className={styles.stands} key={id}>
					{node}
				</div>
			))}
		</nav>
	);
}

/** Coding's sessions and projects, by the button Pi has for them at the page's head. */
function openList(): void {
	document.querySelector<HTMLElement>("[data-coding-rail-open]")?.click();
}

function toTop(): void {
	document.querySelector("[data-frame] > main")?.scrollTo({ top: 0, behavior: "smooth" });
}

/** A press that never became one (ms), and a page that is long in coming. */
const LET_GO = 400;
const LONG = 4_000;

type Lit = {
	/** The address a finger is on, or was until its page came. */
	readonly on: string | undefined;
	readonly down: (href: string) => void;
	readonly up: () => void;
	readonly click: () => void;
	readonly gone: () => void;
};

/** The place pressed is lit from the finger's first touch: its page takes all of the phone for a moment, and nothing is seen then. */
function useLit(): Lit {
	const [on, light] = useState<string>();
	const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
	const until = (ms: number) => {
		clearTimeout(rest.current);
		rest.current = setTimeout(() => light(undefined), ms);
	};
	const gone = () => until(0);
	useEffect(() => () => clearTimeout(rest.current), []);
	return {
		on,
		down: (href) => {
			clearTimeout(rest.current);
			light(href);
		},
		up: () => until(LET_GO),
		click: () => until(LONG),
		gone,
	};
}

/** More than this is many. */
const MANY = 99;

type TabProps = { readonly lit: Lit; readonly look: number; readonly place: Place };

/** With the character its app brings, where it does. */
function Tab(props: TabProps) {
	const Given = useRegistry(Components)?.get(`${DOCK_CHARACTERS}${props.place.id}`)?.value.component as
		| ComponentType<{ readonly children: (character: DockCharacter) => ReactNode }>
		| undefined;
	if (Given === undefined) return <Link {...props} character={CAST[props.place.id]} />;
	return <Given>{(character) => <Link {...props} character={character} />}</Given>;
}

function Link({ character, lit, look, place }: TabProps & { readonly character: DockCharacter | undefined }) {
	const { label, waiting = 0, Icon, href, now, mark, again } = place;
	const press = (event: MouseEvent) => {
		lit.click();
		if (!now) return;
		event.preventDefault();
		again();
	};
	const { gone } = lit;
	const isLit = lit.on === undefined ? now : lit.on === href;
	// Its page is there.
	// biome-ignore lint/correctness/useExhaustiveDependencies: told once, as it comes.
	useEffect(() => {
		if (now) gone();
	}, [now]);
	return (
		<a
			{...mark}
			aria-current={now ? "page" : undefined}
			aria-label={label}
			className={styles.tab}
			data-lit={isLit ? "" : undefined}
			data-studio-hangs={character === undefined ? undefined : ""}
			draggable={false}
			href={href}
			onClick={press}
			onPointerCancel={lit.gone}
			onPointerDown={() => lit.down(href)}
			onPointerUp={lit.up}
		>
			{character === undefined ? <Icon /> : <Hanging character={character} down={isLit} look={look} />}
			{waiting > 0 ? (
				<span aria-hidden="true" className={styles.count} data-studio-waiting={waiting}>
					{waiting > MANY ? `${MANY}+` : waiting}
				</span>
			) : null}
		</a>
	);
}
