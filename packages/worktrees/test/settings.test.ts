// How a place's sessions work with worktrees: the nearest settings count, and whoever may start sessions may change them.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { type PagePerson, person, type TestServer, within } from "@earendil-works/pi-roam/v1/testing";
import { Worktree } from "../contract.ts";
import { settingsAt } from "../settings.server.ts";
import { type Change, type Settings, SettingsKind } from "../settings.ts";
import { comes, openServer } from "./shop.ts";

/** The settings living at `workspace`, as whoever asks has them. */
const own = async (workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) => {
	const listed = await ctx.get(ThingsList, { workspace, kind: SettingsKind.name, from: "here" });
	const { rows } = await until(listed.list, () => true, within("the settings", ctx));
	const thing = rows[0] === undefined ? undefined : idOf(SettingsKind, rows[0]);
	return thing === undefined ? undefined : ctx.get(SettingsKind.contract, { workspace, thing });
};
const counts = (t: TestServer, workspace: WorkspaceId): Promise<Settings> =>
	t.host.root((ctx) => settingsAt(workspace, ctx), context);

it("goes by the nearest settings at or above a session, and lets those change them who may start one", async () => {
	const {
		t,
		pi,
		root,
		owner,
		asOwner,
		asServer,
		project,
		session: open,
		say,
		close,
	} = await openServer(["Hello.", "Hello."]);
	try {
		const as = <T>(who: PagePerson, does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			t.client(who, context).then((client) => client.root(does, context));
		const change = (workspace: WorkspaceId, given: Change, who = owner) =>
			as(who, async (ctx) => {
				const settings = withTicks(await own(workspace, ctx), "edit");
				if (settings === undefined) throw new Error("not theirs to change");
				await settings.change(given, ctx);
			});
		const [shop, other] = [await project("Shop"), await project("Other")];
		await comes("the settings in Pi", () => asOwner(async (ctx) => (await own(pi, ctx)) !== undefined));
		assert.deepEqual(await counts(t, shop), { on: false, pulls: false });
		await change(pi, { on: true });
		assert.deepEqual(await counts(t, shop), { on: true, pulls: false });
		const by = { kind: "person", person: owner.person } as const;
		await asServer(async (ctx) => {
			const args = { workspace: shop, name: "Worktrees", input: { on: false, pulls: true }, by };
			await makeThing(await ctx.get(Things, {}), SettingsKind, args, ctx);
		});
		assert.deepEqual(await counts(t, shop), { on: false, pulls: true });
		// Two who change one thing each lose nothing of the other's.
		await Promise.all([change(shop, { on: true }), change(shop, { pulls: false })]);
		assert.deepEqual(await counts(t, shop), { on: true, pulls: false });
		await change(shop, { on: false });

		// A session goes by them: in the copy where Pi's count, in the folder where the project says otherwise.
		const [there, here] = [await open(other), await open(shop)];
		for (const session of [there, here]) await say(session, "Hello");
		const now = async (session: typeof there) => {
			const tree = await asOwner(async (ctx) =>
				until((await ctx.get(Worktree, { session })).now, () => true, within("the worktree", ctx)),
			);
			return tree?.name ?? "";
		};
		await comes("its copy", async () => (await now(there)) !== "");
		assert.ok(existsSync(join(dirname(root), ".worktrees/shop", await now(there))));
		assert.equal(await now(here), "");
		assert.deepEqual(await counts(t, here), { on: false, pulls: false });

		// Reading them is anyone's in the project, changing them an Editor's.
		const [ben, cy] = [
			await person(t, { name: "Ben", in: [shop], role: "editor" }, context),
			await person(t, { name: "Cy", in: [shop], role: "participant" }, context),
		];
		await change(shop, { pulls: true }, ben);
		assert.deepEqual(await counts(t, shop), { on: false, pulls: true });
		await assert.rejects(change(shop, { pulls: false }, cy), /not theirs to change/);
		assert.equal(await as(cy, async (ctx) => withTicks(await own(shop, ctx), "read")?.settings.value.pulls), true);
	} finally {
		await close();
	}
});
