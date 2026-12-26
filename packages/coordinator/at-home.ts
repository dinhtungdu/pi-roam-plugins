// What this plugin tells Studio's Home: a copy of `HomeRow`, `HomeSource` and `homeRows` in packages/studio/home-rows.ts, as a
// plugin's build takes nothing from a folder beside it. A test holds the two to each other. While Studio is off, nobody
// reads it.
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType } from "react";

export type HomeRow = {
	readonly id: string;
	readonly name: string;
	readonly line?: string;
	readonly when: "now" | "next" | "last";
	readonly at: number;
	readonly Icon: ComponentType;
	readonly href: string;
};
export type HomeSource = ComponentType<{ readonly onRows: (rows: readonly HomeRow[]) => void }>;
export const homeRows = (whose: string, source: HomeSource): ReturnType<typeof componentOf> =>
	componentOf({ name: `tung.studio.home-rows.${whose}` }, source);
