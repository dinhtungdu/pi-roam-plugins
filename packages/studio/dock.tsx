// A phone's bar at its foot, for going quickly between what matters: Home under the Pi mark, the apps, and the Inbox with
// how many wait in it. Each by a thin icon alone and low, as it is under every page. The ends stay; between them the apps go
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
import { type ComponentType, type CSSProperties, type MouseEvent, useEffect, useRef, useState } from "react";
import { GoHome } from "./commands.ts";
import styles from "./dock.module.css";
import { DOCK_ICONS } from "./dock-icon.ts";
import { useGlobals } from "./globals.ts";
import { messages } from "./messages.ts";
import { StudioHome } from "./plugin.ts";
import { useSwitch } from "./switch.ts";
import { THIN } from "./thin-icons.tsx";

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
	const cells: CSSProperties & Record<`--${string}`, number> = { "--places": between.length + 2 + stands.length };
	return (
		<nav aria-label={t("goTo")} className={styles.dock} data-studio-dock="" style={cells}>
			{home === undefined ? null : <Tab lit={lit} place={home} />}
			<div className={styles.apps} data-studio-dock-apps="" ref={list}>
				{between.map((place) => (
					<Tab key={place.id} lit={lit} place={place} />
				))}
			</div>
			{inbox === undefined ? null : (
				<Tab
					lit={lit}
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

function Tab({ lit, place }: { readonly lit: Lit; readonly place: Place }) {
	// The one its app brings, ours, or the app's own.
	const given = useRegistry(Components)?.get(`${DOCK_ICONS}${place.id}`)?.value.component as ComponentType | undefined;
	const Icon = given ?? THIN[place.id] ?? place.Icon;
	const { label, waiting = 0, href, now, mark, again } = place;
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
			draggable={false}
			href={href}
			onClick={press}
			onPointerCancel={lit.gone}
			onPointerDown={() => lit.down(href)}
			onPointerUp={lit.up}
		>
			<Icon />
			{waiting > 0 ? (
				<span aria-hidden="true" className={styles.count} data-studio-waiting={waiting}>
					{waiting > MANY ? `${MANY}+` : waiting}
				</span>
			) : null}
		</a>
	);
}
