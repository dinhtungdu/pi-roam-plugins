// An app's icon in a phone's bar: one of a set drawn in the same thin line, 24 by 24, `currentColor`, 1.35 thick with round ends.
// Without one the app's own icon stands there. Other plugins have a copy of this (README, "For other plugins"); while this one is
// off, nobody reads what they give.
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";

/** What the names of all of them begin with, among the components plugins offer each other. */
export const DOCK_ICONS = "tung.studio.dock-icon.";

/** `icon` as the web facet of the plugin of `app` contributes it, to Pi's own `Components`, as `homeRows` is. */
export const dockIcon = (app: string, icon: ComponentType): ReturnType<typeof componentOf> =>
	componentOf({ name: `${DOCK_ICONS}${app}` }, icon);
