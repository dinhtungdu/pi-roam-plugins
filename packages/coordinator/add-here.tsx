// + after the panel's tabs: a thread, a scheduled task, a document or a board, each made by Pi's own form for it, and
// something made kept as a tab (`views.ts`). A menu on a desktop, a sheet on a phone.

import { IconButton } from "@earendil-works/elanor-react";
import type { KindName, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	AddThing,
	ChatBubbleIcon,
	CloseIcon,
	KeepIcon,
	Menu,
	useAction,
	useKindIcon,
	useLinks,
	useMessages,
	useNames,
	useNarrowViewport,
	usePopup,
	useSelection,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, Fragment, useState } from "react";
import styles from "./app.module.css";
import { Offers } from "./context.tsx";
import { AutomationKind, Results } from "./contract.ts";
import { say } from "./done.tsx";
import { useMayMakeIn } from "./makes.ts";
import { messages } from "./messages.ts";
import { appRoute } from "./route.ts";
import { useKeepView, type View } from "./views.ts";

type Offer = { readonly step: string; readonly label: string; readonly Icon: ComponentType; readonly run: () => void };

/** Documents and boards; widgets are the agents' to make. */
const MADE = [DocumentKind, BoardKind];

export function AddHere({
	workspace,
	session,
	views,
	now,
}: {
	readonly workspace: WorkspaceId;
	/** The coordinator's own, which a scheduled task wakes. */
	readonly session: SessionId | null;
	readonly views: readonly View[];
	/** The view that shows. */
	readonly now: View | undefined;
}) {
	const { t } = useMessages(messages);
	const names = useNames();
	const links = useLinks();
	const iconOf = useKindIcon();
	const narrow = useNarrowViewport();
	const popup = usePopup();
	const action = useAction();
	const keep = useKeepView();
	const results = useSelection(Results, { workspace });
	const [asks, setAsks] = useState<"offers" | "views">();
	const [making, setMaking] = useState<{ readonly kind: KindName; readonly in: WorkspaceId }>();
	const starts = useMayMakeIn(workspace, SessionWorkspace);
	const writes = useMayMakeIn(workspace, DocumentKind);
	const schedules = useMayMakeIn(session ?? workspace, AutomationKind) && session !== null;
	const place = { kind: "workspace", workspace } as const;
	const kept = new Set(views.map(({ row }) => row));
	const rest = results.kind === "ready" ? results.rows.filter(({ row }) => !kept.has(row)) : [];
	const set = (view: View, to: boolean) => {
		if (keep === undefined) return;
		void action.run(async (ctx) => {
			try {
				await keep(view, to, ctx);
				if (to) links.open({ kind: "thing", workspace: view.parent, thing: view.row });
				else links.replace(place, { kind: "piece", piece: appRoute.format({ kind: "threads" }) });
			} catch (error) {
				say({ failed: error });
			}
		});
	};
	const make = (kind: KindName, at: WorkspaceId) => () => setMaking({ kind, in: at });
	const groups: readonly (readonly Offer[])[] = [
		[
			...(starts
				? [
						{
							step: "thread",
							label: t("newThread"),
							Icon: ChatBubbleIcon,
							run: () => links.open(place, { kind: "piece", piece: appRoute.format({ kind: "new" }) }),
						},
					]
				: []),
			...(schedules && session !== null
				? [
						{
							step: "scheduled",
							label: t("scheduledTask"),
							Icon: iconOf(AutomationKind.name),
							run: make(AutomationKind.name, session),
						},
					]
				: []),
		],
		writes
			? MADE.map(({ name }) => ({
					step: name,
					label: names.kind(name),
					Icon: iconOf(name),
					run: make(name, workspace),
				}))
			: [],
		[
			...(rest.length === 0 || keep === undefined
				? []
				: [{ step: "view", label: t("keepView"), Icon: KeepIcon, run: () => setAsks("views") }]),
			...(now === undefined || keep === undefined
				? []
				: [{ step: "close", label: t("closeView"), Icon: CloseIcon, run: () => set(now, false) }]),
		],
	];
	const shown = groups.filter((group) => group.length > 0);
	if (shown.length === 0) return null;
	const all = shown.flat();
	const button = (
		<IconButton
			aria-label={t("add")}
			className={styles.plus}
			data-coordinator-plus=""
			hierarchy="tertiary"
			{...(narrow ? { onClick: () => setAsks("offers") } : {})}
		>
			<AddIcon />
		</IconButton>
	);
	return (
		<>
			{narrow ? (
				button
			) : (
				<Menu.Root popup={popup}>
					<Menu.Trigger render={button} />
					<Menu.Portal>
						<Menu.Positioner align="start" sideOffset={6}>
							<Menu.Popup data-coordinator-adds="">
								{shown.map((group, at) => (
									<Fragment key={group[0]?.step}>
										{at === 0 ? null : <Menu.Separator />}
										{group.map(({ step, label, Icon, run }) => (
											<Menu.Item
												closeOnClick
												data-coordinator-add-kind={step}
												icon={<Icon />}
												key={step}
												onClick={run}
											>
												{label}
											</Menu.Item>
										))}
									</Fragment>
								))}
							</Menu.Popup>
						</Menu.Positioner>
					</Menu.Portal>
				</Menu.Root>
			)}
			{asks === "offers" ? (
				<Offers
					offers={all}
					// What it leads to opens once this has gone.
					onEnd={(step) => {
						setAsks(undefined);
						all.find((each) => each.step === step)?.run();
					}}
					title={t("add")}
				/>
			) : null}
			{asks === "views" ? (
				<Offers
					offers={rest.map(({ row, name, kind }) => ({ step: row, label: name, Icon: iconOf(kind) }))}
					onEnd={(step) => {
						setAsks(undefined);
						const view = rest.find(({ row }) => row === step);
						if (view !== undefined) set(view, true);
					}}
					title={t("keepView")}
				/>
			) : null}
			{making === undefined ? null : (
				<AddThing
					onAdded={(added) => {
						setMaking(undefined);
						// Pi opens a new document or board by itself; a scheduled task shows in the list.
						if (making.kind === AutomationKind.name && added.kind === "thing")
							links.open(place, { kind: "piece", piece: appRoute.format({ kind: "threads" }) });
					}}
					onClose={() => setMaking(undefined)}
					opens={making.kind !== AutomationKind.name}
					start={{ kind: making.kind }}
					workspace={making.in}
				/>
			)}
		</>
	);
}
