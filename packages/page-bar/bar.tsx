// The row of icons at the end of an open page's own bar: the buttons its tools tell of, all of one size, those with "more" behind a "…":
// a menu on a desktop, a sheet on a phone.
import { IconButton, Tooltip } from "@earendil-works/elanor-react";
import {
	ActionRow,
	Components,
	Menu,
	MoreHorizIcon,
	RowList,
	RowSheet,
	useMessages,
	useNarrowViewport,
	usePopup,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./bar.module.css";
import { messages } from "./messages.ts";
import { PAGE_TOOLS, type PageButton, type PageTool } from "./page-tools.ts";
import { type Barred, pagesNow } from "./pages.ts";

export function PageBars() {
	const [pages, setPages] = useState<readonly Barred[]>([]);
	useEffect(() => {
		let queued = 0;
		const look = () => {
			queued = 0;
			const next = pagesNow();
			setPages((now) => {
				const kept = next.map(
					(page) =>
						now.find((one) => one.key === page.key && one.bar === page.bar && one.workspace === page.workspace) ??
						page,
				);
				return kept.length === now.length && kept.every((page, at) => page === now[at]) ? now : kept;
			});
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
	return pages.map((page) => <Bar key={`${page.key}:${page.workspace}`} page={page} />);
}

/** The tools there are, ours last: what another plugin adds comes before copy and download. */
function useTools(): readonly { readonly name: string; readonly Tool: PageTool }[] {
	const registered = useRegistry(Components);
	return useMemo(
		() =>
			[...(registered ?? [])]
				// Cast: `pageTool` alone makes components of these names.
				.flatMap(([name, { value }]) =>
					name.startsWith(PAGE_TOOLS) ? [{ name, Tool: value.component as unknown as PageTool }] : [],
				)
				.sort((a, b) => Number(a.name.endsWith("tung.page-bar")) - Number(b.name.endsWith("tung.page-bar"))),
		[registered],
	);
}

function Bar({ page }: { readonly page: Barred }) {
	const tools = useTools();
	const [said, setSaid] = useState<Readonly<Record<string, readonly PageButton[]>>>({});
	const tell = useCallback(
		(name: string, buttons: readonly PageButton[] | undefined) =>
			setSaid(({ [name]: _before, ...rest }) => (buttons === undefined ? rest : { ...rest, [name]: buttons })),
		[],
	);
	const place = useMemo(() => {
		const element = document.createElement("span");
		element.className = styles.place as string;
		element.setAttribute("data-page-bar", "");
		return element;
	}, []);
	useLayoutEffect(() => {
		page.bar.append(place);
		return () => place.remove();
	}, [page.bar, place]);
	const all = tools.flatMap(({ name }) => said[name] ?? []);
	const more = all.filter((button) => button.place === "more");
	// In one go, once every tool has said what it has: nothing moves aside for a late one.
	const whole = tools.every(({ name }) => said[name] !== undefined);
	return (
		<>
			{tools.map(({ name, Tool }) => (
				<Told key={name} name={name} page={page} tell={tell} Tool={Tool} />
			))}
			{whole
				? createPortal(
						<>
							{all
								.filter((button) => button.place === "row")
								.map((button) => (
									<RowButton button={button} key={button.id} />
								))}
							{more.length === 0 ? null : <More buttons={more} />}
						</>,
						place,
					)
				: null}
		</>
	);
}

function Told({
	name,
	page,
	tell,
	Tool,
}: {
	readonly name: string;
	readonly page: Barred;
	readonly tell: (name: string, buttons: readonly PageButton[] | undefined) => void;
	readonly Tool: PageTool;
}) {
	const onButtons = useCallback((buttons: readonly PageButton[]) => tell(name, buttons), [name, tell]);
	useEffect(() => () => tell(name, undefined), [name, tell]);
	return <Tool onButtons={onButtons} page={page} />;
}

function Named({ label, children }: { readonly label: string; readonly children: ReactElement }) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger render={children} />
			<Tooltip.Portal>
				<Tooltip.Positioner side="bottom" sideOffset={6}>
					<Tooltip.Popup>{label}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

function RowButton({ button: { id, label, Icon, on, count = 0, onPress } }: { readonly button: PageButton }) {
	return (
		<Named label={label}>
			<IconButton
				aria-label={count === 0 ? label : `${label}, ${count}`}
				aria-pressed={on}
				className={styles.button}
				data-counts={count === 0 ? undefined : ""}
				data-page-button={id}
				onClick={onPress}
			>
				<Icon />
				{count === 0 ? null : <span className={styles.count}>{count}</span>}
			</IconButton>
		</Named>
	);
}

function More({ buttons }: { readonly buttons: readonly PageButton[] }) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const popup = usePopup();
	const [open, setOpen] = useState(false);
	const chosen = useRef<PageButton>(undefined);
	const trigger = (
		<IconButton
			aria-label={t("more")}
			className={styles.button}
			data-page-button="more"
			onClick={narrow ? () => setOpen(true) : undefined}
		>
			<MoreHorizIcon />
		</IconButton>
	);
	if (narrow)
		return (
			<>
				{trigger}
				{open ? (
					<RowSheet
						Icon={MoreHorizIcon}
						line={null}
						onClose={() => {
							setOpen(false);
							// What it leads to opens once this has gone.
							chosen.current?.onPress();
							chosen.current = undefined;
						}}
						title={t("more")}
					>
						{({ close }) => (
							<RowList>
								{buttons.map((button) => (
									<ActionRow
										data={{ "data-page-more": button.id }}
										Icon={button.Icon}
										key={button.id}
										label={button.label}
										onChoose={() => {
											chosen.current = button;
											close();
										}}
										plain
									/>
								))}
							</RowList>
						)}
					</RowSheet>
				) : null}
			</>
		);
	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger render={trigger} />
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={6}>
					<Menu.Popup>
						{buttons.map(({ id, label, Icon, onPress }) => (
							<Menu.Item closeOnClick data-page-more={id} icon={<Icon />} key={id} onClick={onPress}>
								{label}
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
