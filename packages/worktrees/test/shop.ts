// A shop in a repository, on a server with no page: its projects, sessions in them, and what the machine's owner asks.
import { execFile } from "node:child_process";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { worktreesPlugin } from "../plugin.ts";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));

type Script = Parameters<typeof testModelProvider>[1]["script"];

/** `plugin`: another version of this one, for what it leaves behind. */
export async function openServer(script: Script = [], plugin = ROOT) {
	const top = await realpath(await mkdtemp(join(tmpdir(), "worktrees-server-")));
	const root = join(top, "shop");
	const git = async (cwd: string, ...args: string[]) =>
		(await promisify(execFile)("git", ["-C", cwd, ...args])).stdout.trim();
	await git(top, "init", "-q", "-b", "main", root);
	await git(root, "config", "user.name", "Ann");
	await git(root, "config", "user.email", "ann@example.com");
	await writeFile(join(root, "cart.ts"), "1\n");
	await git(root, "add", ".");
	await git(root, "commit", "-qm", "The shop");
	const t = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	const owner = await machineOwner(t, context);
	const asServer = <T>(does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => t.host.root(does, context);
	const pi = await asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
	const provider = await testModelProvider(t, { workspace: pi, by: owner, script }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const by = { kind: "person", person: owner.person } as const;
	/** The project's folder on this device. */
	const place = () =>
		asServer(async (ctx) => {
			const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
			const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
			return { machine: rows[0]?.thing as string as MachineId, folder: root as FolderPath };
		});
	return {
		t,
		git,
		place,
		pi,
		root,
		owner,
		asServer,
		asOwner: async <T>(does: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
			(await t.client(owner, context)).root(does, context),
		project: (name: string, workspace: WorkspaceId = pi) =>
			asServer(async (ctx) => {
				const args = { workspace, name, input: { folder: root, model }, by };
				return (await makeWorkspace(await ctx.get(Things, {}), Project, args, ctx)).workspace;
			}),
		session: (workspace: WorkspaceId): Promise<SessionId> =>
			asServer(async (ctx) => {
				const input = { location: { kind: "folder", location: await place() } as const, model };
				const made = await makeWorkspace(
					await ctx.get(Things, {}),
					SessionWorkspace,
					{ workspace, name: "Cart", input, by },
					ctx,
				);
				return sessionOf(made.workspace);
			}),
		/** Says something to the session's agent, and is gone while it works. */
		say: (session: SessionId, text: string) =>
			asServer(async (ctx) => {
				const author = { kind: "plugin", plugin: worktreesPlugin.name, name: "Test" } as const;
				const control = await ctx.get(SessionControl, { session });
				await control.send({ text, author, requestId: crypto.randomUUID() }, ctx);
			}),
		close: async () => {
			await t.close(context);
			await rm(top, { recursive: true, force: true });
		},
	};
}

/** Waits until `holds`, or says `what` never came. */
export async function comes(what: string, holds: () => Promise<boolean> | boolean): Promise<void> {
	for (let tries = 0; tries < 200; tries++) {
		if (await holds()) return;
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error(`never came: ${what}`);
}
