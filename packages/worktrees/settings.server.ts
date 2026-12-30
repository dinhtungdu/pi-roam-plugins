// The settings on the server: each thing's own, and which of them counts at a place. Server code of this plugin only: it
// checks no caller, and `ctx` is the server's own.
import {
	type Ctx,
	type FacetHost,
	idOf,
	type PiRoamPrincipal,
	ThingsList,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { worktreesPlugin } from "./plugin.ts";
import { type Change, FIRST, Settings, SettingsKind } from "./settings.ts";

const Kept = worktreesPlugin.thingValue(SettingsKind, "settings-state", { version: 1, schema: Settings, empty: FIRST });

/** Those given in `change` over `now`. */
const changed = (now: Settings, { on = now.on, pulls = now.pulls }: Change): Settings => ({ on, pulls });

/** The settings thing that counts at `workspace`, or (`from`) lives there; `undefined`: none. */
async function thingAt(workspace: WorkspaceId, from: "" | "here", ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace, kind: SettingsKind.name, from });
	const listed = await things.list.watch(ctx);
	const nearest = listed.value.rows.findLast((row) => !row.hidden);
	await listed.stop();
	const thing = nearest === undefined ? undefined : idOf(SettingsKind, nearest);
	return thing === undefined
		? undefined
		: withTicks(await ctx.get(SettingsKind.contract, { workspace, thing }), "edit");
}

/** The settings that count at `workspace`: the nearest at or above it, as Pi reads its session defaults. */
export async function settingsAt(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<Settings> {
	return (await thingAt(workspace, "", ctx))?.settings.value ?? FIRST;
}

export function serveSettings(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, SettingsKind, {
		values: [Kept],
		making: async ({ thing, input }, ctx) => {
			await Kept.start(thing, changed(FIRST, input), ctx);
		},
		implement: ({ thing, self }) => {
			const kept = Kept.at(self, thing);
			return {
				settings: () => kept.value,
				change: (change, ctx) => kept.update((now) => changed(now, change), ctx),
			};
		},
	});
}
