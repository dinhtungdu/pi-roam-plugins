// The head of what is open, a coordinator or a thread: the way back, its sign, and its name, behind which stands what can
// be done with it. A coordinator's is in the page's own bar, where Coding has a session's name, and on a phone
// a thread's too; beside a chat a thread's stands over it. A press on the name opens a sheet on a phone, a menu on a desktop.

import { IconButton } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	ChevronLeftIcon,
	KeyboardArrowDownIcon,
	Menu,
	RowList,
	RowSheet,
	useAction,
	useNarrowViewport,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem, TitleBarTitle } from "@earendil-works/pi-roam/v1/web/chrome";
import { type ComponentType, Fragment, type ReactNode, useRef, useState } from "react";
import styles from "./app.module.css";
import { say } from "./done.tsx";
import { coordinatorPlugin } from "./plugin.ts";
import { CoordinatorIcon } from "./sign.tsx";

/** Something to do with what a head names: it opens something, does it at once, or takes a new name. */
export type Act = { readonly id: string; readonly label: string; readonly Icon: ComponentType } & (
	| { readonly kind: "open"; readonly open: () => void }
	| { readonly kind: "run"; readonly run: (ctx: Context) => Promise<unknown> }
	| { readonly kind: "rename"; readonly rename: (name: string, ctx: Context) => Promise<unknown> }
);

export type HeadProps = {
	readonly name: string;
	readonly mark?: ReactNode;
	readonly back: { readonly label: string; readonly go: () => void };
	/** What its name opens, in groups; none: the name alone. */
	readonly acts?: readonly (readonly Act[])[];
	/** Beside the chat: on a desktop it stands over what it names. */
	readonly beside?: boolean;
	readonly data?: Readonly<Record<`data-${string}`, string>>;
};

/** The head (see the file's head). */
export function Head({ name, mark, back, acts = [], beside = false, data }: HeadProps) {
	const narrow = useNarrowViewport();
	const way = (
		<IconButton aria-label={back.label} data-coordinator-back="" hierarchy="tertiary" onClick={back.go}>
			<ChevronLeftIcon />
		</IconButton>
	);
	const groups = acts.filter((group) => group.length > 0);
	const title =
		groups.length === 0 ? (
			<span className={styles.title}>{name}</span>
		) : narrow ? (
			<NameSheet groups={groups} mark={mark} name={name} />
		) : (
			<NameMenu groups={groups} mark={mark} name={name} />
		);
	if (narrow)
		return (
			<>
				<TitleBarItem id={coordinatorPlugin.id("back")}>{way}</TitleBarItem>
				<TitleBarTitle
					icon={mark}
					title={
						<span className={styles.barTitle} {...data}>
							{title}
						</span>
					}
				/>
			</>
		);
	const line = (
		<div className={beside ? styles.head : styles.inBar} {...data}>
			{way}
			{mark}
			{title}
		</div>
	);
	return beside ? line : <TitleBarItem id={coordinatorPlugin.id("name")}>{line}</TitleBarItem>;
}

type NameProps = {
	readonly name: string;
	readonly mark: ReactNode;
	readonly groups: readonly (readonly Act[])[];
};

/** The act that takes a new name, if there is one. */
const renameIn = (groups: NameProps["groups"]) => {
	const found = groups.flat().find((each) => each.kind === "rename");
	return found?.kind === "rename" ? found.rename : undefined;
};

/** Does `act`; what goes wrong is said at the top of the page, as what it was pressed in may be gone. */
function useDo(): (act: Act) => void {
	const action = useAction();
	return (act) => {
		if (act.kind === "open") return act.open();
		if (act.kind === "rename") return;
		const { run } = act;
		void action.run(async (ctx) => {
			try {
				await run(ctx);
			} catch (error) {
				say({ failed: error });
			}
		});
	};
}

function NameButton({ name, ...props }: { readonly name: string; readonly onClick?: () => void }) {
	return (
		<button {...props} className={styles.name} data-coordinator-name="" type="button">
			<span>{name}</span>
			<KeyboardArrowDownIcon />
		</button>
	);
}

/** On a phone: the acts as rows of a sheet. What is chosen happens once that has gone. */
function NameSheet({ name, mark, groups }: NameProps) {
	const onRename = renameIn(groups);
	const [open, setOpen] = useState(false);
	const chosen = useRef<Act>(undefined);
	const act = useDo();
	return (
		<>
			<NameButton name={name} onClick={() => setOpen(true)} />
			{open ? (
				<RowSheet
					data={{ "data-coordinator-acts": "" }}
					Icon={mark === undefined ? CoordinatorIcon : () => mark}
					line={null}
					onClose={() => {
						setOpen(false);
						if (chosen.current !== undefined) act(chosen.current);
						chosen.current = undefined;
					}}
					{...(onRename === undefined ? {} : { onRename })}
					title={name}
				>
					{({ close, rename: begin }) =>
						groups.map((group) => (
							<RowList key={group[0]?.id}>
								{group.map((each) => (
									<ActionRow
										data={{ "data-coordinator-act": each.id }}
										Icon={each.Icon}
										key={each.id}
										label={each.label}
										onChoose={() => {
											if (each.kind === "rename") return begin();
											chosen.current = each;
											close();
										}}
										plain
									/>
								))}
							</RowList>
						))
					}
				</RowSheet>
			) : null}
		</>
	);
}

/** On a desktop: the acts as a menu under the name. */
function NameMenu({ name, mark, groups }: NameProps) {
	const onRename = renameIn(groups);
	const popup = usePopup();
	const [renaming, setRenaming] = useState(false);
	const act = useDo();
	return (
		<>
			<Menu.Root popup={popup}>
				<Menu.Trigger render={<NameButton name={name} />} />
				<Menu.Portal>
					<Menu.Positioner align="start" sideOffset={6}>
						<Menu.Popup data-coordinator-acts="">
							{groups.map((group, at) => (
								<Fragment key={group[0]?.id}>
									{at === 0 ? null : <Menu.Separator />}
									{group.map((each) => (
										<Menu.Item
											closeOnClick
											data-coordinator-act={each.id}
											icon={<each.Icon />}
											key={each.id}
											onClick={() => (each.kind === "rename" ? setRenaming(true) : act(each))}
										>
											{each.label}
										</Menu.Item>
									))}
								</Fragment>
							))}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{renaming && onRename !== undefined ? (
				<RowSheet
					Icon={mark === undefined ? CoordinatorIcon : () => mark}
					line={null}
					onClose={() => setRenaming(false)}
					onRename={onRename}
					rename="only"
					title={name}
				>
					{() => null}
				</RowSheet>
			) : null}
		</>
	);
}
