// The settings that count at a place, on the page, and their change, for the short ways to them beside the message field
// and in a worktree's sheet. A change is of the place's own settings; the first makes them, starting from those that
// count there, as Pi does for its session defaults.
import { idOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useMakeIn, useThing, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { type Change, FIRST, SETTINGS_NAME, type Settings, SettingsKind } from "./settings.ts";

export type Chosen = {
	readonly settings: Settings;
	/** Answers whether it is done; `undefined`: it isn't the person's to choose. */
	readonly change: ((change: Change) => Promise<boolean>) | undefined;
	readonly pending: boolean;
	readonly error: string | undefined;
};

const SETTINGS = ["settings"] as const;
const MAKES = ["makes"] as const;

/** `undefined` until they are known. */
export function useSettings(place: WorkspaceId): Chosen | undefined {
	const things = useThings(place, { kind: SettingsKind });
	const nearest = things.kind === "ready" ? things.rows.findLast((row) => !row.hidden) : undefined;
	const hold = useThing(
		SettingsKind,
		place,
		nearest === undefined ? undefined : idOf(SettingsKind, nearest),
		SETTINGS,
	);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const at = useWorkspace(place, MAKES);
	const here = at.kind === "ready" ? at.held : undefined;
	const changing = useAction(held);
	const making = useAction(here);
	const makeIn = useMakeIn();
	// Read before anything is left out: Pi warns of what is asked for and not read.
	const may = here?.data.makes.includes(SettingsKind.name) === true;
	if (things.kind !== "ready" || (nearest !== undefined && held === undefined)) return undefined;
	const settings = held?.data.settings ?? FIRST;
	// From here (`null`) it is the place's own.
	const own = nearest?.from === null ? held?.can.edit : undefined;
	const change =
		own !== undefined
			? async (given: Change) => (await changing.run((ctx) => own.change(given, ctx))).kind === "done"
			: may && nearest?.from !== null
				? async (given: Change) => {
						const input = { ...settings, ...given };
						const made = await making.run((ctx) =>
							makeIn(place, SettingsKind, { name: SETTINGS_NAME, input }, ctx),
						);
						return made.kind === "done";
					}
				: undefined;
	return {
		settings,
		change,
		pending: changing.pending || making.pending,
		error: changing.error ?? making.error,
	};
}
