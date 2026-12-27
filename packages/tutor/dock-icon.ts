// A copy of `dockIcon` in packages/studio/dock-icon.ts, as a plugin's build takes nothing from a folder beside it.
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";

/** What the names of all of them begin with, among the components plugins offer each other. */
export const DOCK_ICONS = "tung.studio.dock-icon.";

/** `icon` as the web facet of the plugin of `app` contributes it, to Pi's own `Components`, as `homeRows` is. */
export const dockIcon = (app: string, icon: ComponentType): ReturnType<typeof componentOf> =>
	componentOf({ name: `${DOCK_ICONS}${app}` }, icon);
