// How a session's work ends, as its last pill says it: what is still to do by where the project's work goes, and that it is
// done, also where someone pushed it by hand. GitHub is the tests' own (`hub.ts`).
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { it } from "node:test";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { Keeper } from "../keeper.ts";
import { SETTINGS_NAME, SettingsKind } from "../settings.ts";
import { TreeStore } from "../store.ts";
import { Hub } from "./hub.ts";
import { openServer } from "./shop.ts";

it("says what is left to do, and that it is done, on main or in a pull request", async () => {
	const { PATH } = process.env;
	const { root, git, owner, asServer, project, session: open, close } = await openServer();
	const hub = new Hub(dirname(root), root);
	process.env.PATH = hub.path;
	try {
		const place = await project("Shop");
		const begun = async () => {
			const session = await open(place);
			const path = await asServer(async (ctx) => {
				await (await ctx.get(Keeper, {})).begin({ session }, ctx);
				return (await (await ctx.get(TreeStore, {})).trees.one.page({ session }, 1, ctx)).items[0]?.path ?? "";
			});
			const keeper = <T>(does: (keeper: Awaited<ReturnType<typeof held>>, ctx: Ctx) => Promise<T>) =>
				asServer(async (ctx) => does(await held(ctx), ctx));
			const commit = async (file: string) => {
				await writeFile(join(path, file), `${file}\n`);
				await git(path, "add", ".");
				await git(path, "commit", "-qm", `Add ${file}`);
			};
			const ending = () => keeper((one, ctx) => one.ending({ session }, ctx));
			const worked = () => keeper((one, ctx) => one.worked({ session }, ctx));
			return { session, path, keeper, commit, ending, worked };
		};
		type Ctx = Parameters<Parameters<typeof asServer>[0]>[0];
		const held = (ctx: Ctx) => ctx.get(Keeper, {});

		const one = await begun();
		assert.deepEqual([await one.ending(), await one.worked()], [{ at: "none", number: 0 }, false], "only talked");
		await writeFile(join(one.path, "pay.ts"), "pay\n");
		assert.equal((await one.ending()).at, "none", "not committed");
		await one.commit("pay.ts");
		assert.deepEqual([await one.ending(), await one.worked()], [{ at: "land", number: 0 }, true]);
		await one.keeper((keeper, ctx) => keeper.land({ session: one.session }, ctx));
		assert.deepEqual([await one.ending(), await one.worked()], [{ at: "landed", number: 0 }, true]);
		await one.commit("tea.ts");
		assert.equal((await one.ending()).at, "land", "something new since");
		await git(one.path, "push", "-q", "origin", "HEAD:main");
		assert.equal((await one.ending()).at, "landed", "pushed by hand");
		// What others put on main since doesn't make a session that only talked a finished one.
		await git(root, "pull", "-q", "--ff-only", "origin", "main");
		assert.equal((await (await begun()).ending()).at, "none");

		await asServer(async (ctx) => {
			const by = { kind: "person", person: owner.person } as const;
			await makeThing(
				await ctx.get(Things, {}),
				SettingsKind,
				{ workspace: place, name: SETTINGS_NAME, input: { pulls: true }, by },
				ctx,
			);
		});
		assert.equal((await one.ending()).at, "landed", "it went out before the project changed its way");
		const two = await begun();
		await two.commit("menu.ts");
		assert.deepEqual(await two.ending(), { at: "open", number: 0 });
		await two.keeper((keeper, ctx) => keeper.publish({ session: two.session }, ctx));
		assert.deepEqual(await two.ending(), { at: "sent", number: 12 });
		await two.commit("list.ts");
		assert.deepEqual(await two.ending(), { at: "open", number: 12 });
		await two.keeper((keeper, ctx) => keeper.publish({ session: two.session }, ctx));
		const head = await git(two.path, "rev-parse", "HEAD");
		await two.keeper((keeper, ctx) => keeper.merge({ session: two.session, number: 12, head }, ctx));
		assert.deepEqual(await two.ending(), { at: "merged", number: 12 });
	} finally {
		await close();
		process.env.PATH = PATH;
	}
});
