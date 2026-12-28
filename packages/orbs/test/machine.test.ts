// The machine "Amp Orb" as Pi offers it: a new session that is to work there gets an orb of its own.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { OrbKind } from "../contract.ts";
import { orbsPlugin } from "../plugin.ts";
import { OrbStore } from "../store.ts";

const plugin = (folder: string) => fileURLToPath(new URL(`../../${folder}/`, import.meta.url));

for (const inProject of [true, false])
	it(`gives a session a fresh orb, ${inProject ? "its project on a new branch" : "with an empty folder where it has no project"}`, () =>
		begun(inProject));

async function begun(inProject: boolean) {
	const size = inProject ? "a1.medium" : "a1.small";
	const top = realpathSync(mkdtempSync(join(tmpdir(), "orbs-machine-")));
	const home = join(top, "home");
	Object.assign(process.env, {
		ORBS_FAKE: top,
		TUNG_ORBS_HOME: home,
		TUNG_ORBS_AMP: fileURLToPath(new URL("amp.mjs", import.meta.url)),
	});
	const shop = join(top, "shop");
	const git = (cwd: string, ...args: string[]) =>
		execFileSync("git", ["-C", cwd, ...args])
			.toString()
			.trim();
	git(top, "init", "-q", "-b", "main", shop);
	writeFileSync(join(shop, "cart.ts"), "1\n");
	mkdirSync(join(shop, ".agents"));
	writeFileSync(join(shop, ".agents/setup"), "#!/bin/sh\necho ready > set-up\n", { mode: 0o755 });
	git(shop, "add", ".");
	git(shop, "-c", "user.name=Ann", "-c", "user.email=ann@example.com", "commit", "-qm", "The shop");
	git(top, "clone", "-q", "--bare", shop, "shared.git");
	git(shop, "remote", "add", "origin", join(top, "shared.git"));
	const t = await testServer({ plugins: [plugin("orbs"), plugin("worktrees"), TEST_MODEL_PROVIDER] }, context);
	try {
		const owner = await machineOwner(t, context);
		const by = { kind: "person", person: owner.person } as const;
		const pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		const script = [callAnswer("bash", { command: "echo pay > pay.ts" }), "Done."];
		const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		await t.host.root(async (ctx) => {
			if (inProject) await (await ctx.get(OrbStore, {})).choose({ size: "a1.medium" }, ctx);
			const things = await ctx.get(Things, {});
			const orbs = await ctx.get(ThingsList, { workspace: pi, kind: OrbKind.name, from: "" });
			const { rows } = await until(orbs.list, (now) => now.rows.length > 0, within("the machine", ctx));
			const machine = rows[0]?.thing as string as MachineId;
			const project = { workspace: pi, name: "Shop", input: { folder: shop, model }, by };
			const made0 = await makeWorkspace(things, Project, project, ctx);
			const workspace = inProject ? made0.workspace : pi;
			const input = { location: { kind: "scratch", machine } as const, model };
			const made = await makeWorkspace(things, SessionWorkspace, { workspace, name: "Pay", input, by }, ctx);
			const control = await ctx.get(SessionControl, { session: sessionOf(made.workspace) });
			const author = { kind: "plugin", plugin: orbsPlugin.name, name: "Test" } as const;
			await control.send({ text: "Add Apple Pay", author, requestId: crypto.randomUUID() }, ctx);
		}, context);
		const clone = join(home, inProject ? "workspace/repo" : "workspace");
		for (let i = 0; i < 300 && !existsSync(join(clone, "pay.ts")); i++) await new Promise((r) => setTimeout(r, 100));
		assert.equal(existsSync(join(clone, "pay.ts")), true);
		assert.equal(
			existsSync(join(clone, "set-up")),
			inProject,
			"the project's setup ran before the agent did anything",
		);
		if (inProject) assert.match(git(clone, "branch", "--show-current"), /^pi\/orb-/);
		assert.equal(existsSync(join(home, ".worktrees")), false);
		assert.equal(existsSync(join(shop, "pay.ts")), false);
		assert.equal(
			readFileSync(join(top, "calls"), "utf8")
				.match(/^start .*$/gm)
				?.join(),
			`start ${size}`,
		);
	} finally {
		writeFileSync(join(top, "stop"), "");
		await t.close(context);
	}
}
