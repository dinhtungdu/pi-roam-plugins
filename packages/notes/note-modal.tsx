// Any Markdown file on This device, read as a note over whatever page is open: what an agent links to when it hands a person
// a note it wrote or found, without putting it at a place first. Read through Pi's Files at Pi itself, so it shows only to
// someone who may read that machine's files there.
import { IconButton, Modal } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import {
	CloseIcon,
	ErrorLine,
	type RouteShape,
	useAction,
	useHeld,
	useMessages,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import {
	CommandScopeProvider,
	type ModalRouteProps,
	openModalRoute,
	useOverlayCommandScope,
} from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useEffectEvent, useState } from "react";
import { type NoteAt, NoteModalRoute } from "./contract.ts";
import { messages } from "./messages.ts";
import { NoteText } from "./note-view.tsx";
import styles from "./notes.module.css";
import { fileOfPiece, nameOf, pieceOfFile } from "./words.ts";

/** The modal route's piece: the file's full path, one segment a folder. */
export const notePiece: RouteShape<string> = {
	parse: (segments) => {
		// Read back from the address, a trust boundary: anything may be typed there.
		const path = fileOfPiece(segments);
		return path === undefined ? undefined : { value: path, inner: [] };
	},
	format: pieceOfFile,
};

/**
 * For the page's life: a press on a note's link (`fileAddress`, in an answer or anywhere) opens it over the page shown, in
 * this tab, instead of a new one at Pi's front page. A press asking for a new tab (a modifier, the middle button) still gets one.
 */
export function NoteLinks() {
	useEffect(() => {
		const press = (event: MouseEvent) => {
			if (
				event.defaultPrevented ||
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey
			)
				return;
			const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
			const path = link === null ? undefined : fileOfLink(link.getAttribute("href") ?? "");
			if (path === undefined) return;
			event.preventDefault();
			event.stopPropagation();
			openModalRoute(NoteModalRoute, pieceOfFile(path));
		};
		document.addEventListener("click", press, { capture: true });
		return () => document.removeEventListener("click", press, { capture: true });
	}, []);
	return null;
}

/** The file a note's link shows (an address written by anyone: a trust boundary); none for any other link. */
function fileOfLink(href: string): string | undefined {
	const url = URL.parse(href, location.href);
	const modal = url?.protocol.startsWith("http") ? url.searchParams.get("modal") : null;
	if (modal === null || modal === undefined || !modal.startsWith(`${NoteModalRoute}/`)) return undefined;
	return fileOfPiece(
		modal
			.slice(NoteModalRoute.length + 1)
			.split("/")
			.filter(Boolean),
	);
}

const INFO = ["info"] as const;
const NO_READ = [] as const;
const DEVICE = { kind: ThisDevice } as const;
/** How many folders up a vault's `.obsidian` is looked for. */
const UP_MAX = 12;

export function NoteModal({ route, close }: ModalRouteProps<string>) {
	const { t } = useMessages(messages);
	const path = route.value;
	const scope = useOverlayCommandScope();
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const workspace = pi.kind === "ready" && pi.held.data.info.present ? pi.held.data.info.workspace : undefined;
	return (
		<Modal.Root onOpenChange={(open) => (open ? undefined : close())} open>
			<Modal.Portal>
				<Modal.Backdrop variant="blur" />
				<Modal.Viewport>
					<Modal.Popup className={styles.modal} data-notes-modal="" ref={scope.ref}>
						<CommandScopeProvider scope={scope}>
							<div className={styles.head}>
								<Modal.Title className={styles.title}>{nameOf(path)}</Modal.Title>
								<IconButton aria-label={t("close")} hierarchy="tertiary" onClick={close}>
									<CloseIcon />
								</IconButton>
							</div>
							<div className={styles.body}>
								{pi.kind === "unavailable" ? <ErrorLine text={t("needsUse")} /> : null}
								{workspace === undefined ? null : <OnThisDevice path={path} workspace={workspace} />}
							</div>
						</CommandScopeProvider>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

/** The file at `path` on This device, read through Files at Pi (`workspace`). */
function OnThisDevice({ workspace, path }: { readonly workspace: WorkspaceId; readonly path: string }) {
	const { t } = useMessages(messages);
	const devices = useThings(workspace, DEVICE);
	const machine = devices.kind === "ready" ? (devices.rows.at(-1)?.thing as MachineId | undefined) : undefined;
	const found = useVault(workspace, machine, path);
	if (devices.kind === "ready" && machine === undefined) return <ErrorLine text={t("needsUse")} />;
	return found === undefined ? null : <NoteText at={found.at} inVault={found.inVault} markup workspace={workspace} />;
}

/**
 * The file at `path` as a note: in the vault around it (the nearest folder up holding `.obsidian`), else in its own folder,
 * then shown without Obsidian's links. None while that is looked for.
 */
function useVault(workspace: WorkspaceId, machine: MachineId | undefined, path: string) {
	const hold = useHeld(Files, machine === undefined ? undefined : { workspace, machine }, NO_READ);
	const files = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction();
	const [found, setFound] = useState<{ readonly path: string; readonly at: NoteAt; readonly inVault: boolean }>();
	const look = useEffectEvent(async (from: NonNullable<typeof files>, machine: MachineId, path: string) => {
		const result = await action.run(async (ctx) => {
			const folders = path.split("/").slice(1, -1);
			for (let up = folders.length; up > 0 && folders.length - up < UP_MAX; up--) {
				const folder = `/${folders.slice(0, up).join("/")}`;
				const there = await from.entry({ folder, name: ".obsidian" }, ctx).catch(() => undefined);
				if (there !== undefined && there.kind !== "absent") return { folder, inVault: true };
			}
			return { folder: path.slice(0, path.lastIndexOf("/")), inVault: false };
		});
		if (result.kind !== "done") return;
		const { folder, inVault } = result.value;
		setFound({ path, at: { machine, vault: folder, note: path.slice(folder.length + 1) } as NoteAt, inVault });
	});
	useEffect(() => {
		if (files !== undefined && machine !== undefined) void look(files, machine, path);
	}, [files, machine, path]);
	return found?.path === path ? found : undefined;
}
