// The coordinator as a view of its own place, for Coding to draw beside its sidebar (a try, Tung 2 Jan 2027): the same
// screen the app draws (`workspace-screen.tsx`), its tabs as the view's piece of the address. A thread opens in Coding as
// the session it is, with the sidebar's whole menu. The app stays as it was.

import type { WorkspaceViewProps } from "@earendil-works/pi-roam/v1/web";
import type { AppRoute } from "./route.ts";
import { WorkspaceScreen } from "./workspace-screen.tsx";

export const IN_CODING_READ = ["info"] as const;

const HERE = { kind: "here" } as const;

export function CoordinatorInCoding({ workspace, held, route }: WorkspaceViewProps<typeof IN_CODING_READ, AppRoute>) {
	return (
		<WorkspaceScreen
			focus={HERE}
			key={workspace}
			name={held.data.info.name}
			route={route}
			target={{ kind: "workspace", workspace }}
			workspace={workspace}
		/>
	);
}
