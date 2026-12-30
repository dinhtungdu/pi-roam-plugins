// The app (`tung.coordinator.app`). In a coordinated workspace, wherever it is: the chat with its coordinator beside
// its threads (`workspace-screen.tsx`). At home, or at Pi: the coordinators the reader sees anywhere (`home.tsx`).
// Anywhere else it says that it can't show the place.

import { type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { AppCannotShow, type AppProps, NotAvailable, type Target } from "@earendil-works/pi-roam/v1/web";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import styles from "./app.module.css";
import { CoordinatedWorkspace, CoordinatorApp } from "./contract.ts";
import { CoordinatorsHome } from "./home.tsx";
import type { AppRoute, Focus } from "./route.ts";
import { WorkspaceScreen } from "./workspace-screen.tsx";

/** The app (see the file's head). */
export function CoordinatorAppView({ path, focus, route }: AppProps<AppRoute>) {
	const at = path.findLast(({ kind }) => kind === CoordinatedWorkspace.name);
	if (at === undefined)
		return path.length <= 1 && (focus === null || focus.kind === "workspace") ? (
			<CoordinatorsHome />
		) : (
			<div className={styles.page}>
				{focus === null ? null : <AppCannotShow app={CoordinatorApp} target={focus} />}
			</div>
		);
	const last = path.at(-1);
	const session = last?.kind === SessionWorkspace.name ? sessionOf(last.workspace) : undefined;
	// A guest has one thread: the thread alone, the whole screen. The workspace's own address is Roam's to refuse them.
	if (!at.present)
		return session === undefined ? (
			<NotAvailable />
		) : (
			<div className={styles.guest} data-coordinator-guest={session}>
				<SessionFrame session={session} />
			</div>
		);
	return (
		<WorkspaceScreen
			focus={focusOf(focus, at.workspace, session)}
			key={at.workspace}
			name={at.name}
			route={route}
			target={focus}
			workspace={at.workspace}
		/>
	);
}

/** What the address names in the coordinated workspace `workspace`, `session` the session it is at. */
function focusOf(focus: Target | null, workspace: string, session: SessionId | undefined): Focus {
	if (focus?.kind === "thing") return { kind: "thing", workspace: focus.workspace, thing: focus.thing };
	if (focus?.kind !== "workspace" || focus.workspace === workspace) return { kind: "here" };
	return session === undefined ? { kind: "place", workspace: focus.workspace } : { kind: "session", session };
}
