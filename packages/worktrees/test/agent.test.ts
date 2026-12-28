// A session's own agent moves it into a worktree in the middle of its run, and puts the work on main from there: what it is
// told before and after, where its next call runs, and what it hears of files not committed.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { testHarness, within } from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxToolCall, WorkerBusy } from "@earendil-works/pi-roam/v1/worker";
import { AgentWorktree, Worktree } from "../contract.ts";
import { TreeStore } from "../store.ts";
import { TOOLS } from "../told.ts";
import { comes, openServer, ROOT } from "./shop.ts";

/** What gives a session's agent its folder, and bash and the file tools there. */
const PIS = ["environments", "tools"].map((name) =>
	fileURLToPath(new URL(`../../../node_modules/@earendil-works/pi-roam/plugins/${name}/`, import.meta.url)),
);
const PLUGINS = [ROOT, ...PIS];

const call = (tool: string, args: Record<string, string>) =>
	fauxAssistantMessage([fauxToolCall(tool, args)], { stopReason: "toolUse" });
const script = (code: string) => call("codemode", { code });

it("moves itself into a copy in the middle of its run, with its own changes, and lands them", async () => {
	const { t, root, git, place, asOwner, asServer, close } = await openServer();
	const h = await testHarness(t, { plugins: PLUGINS, settings: "agent thing", location: await place() }, context);
	try {
		await git(dirname(root), "clone", "-q", "--bare", root, "shared.git");
		await git(root, "remote", "add", "origin", join(dirname(root), "shared.git"));
		await git(root, "fetch", "-q");
		// Someone else's, before this session did anything.
		await writeFile(join(root, "theirs.ts"), "theirs\n");
		const heard: string[] = [];
		const told: string[] = [];
		const then = (next: ReturnType<typeof call>) => () => {
			heard.push(h.results().at(-1)?.text ?? "");
			told.push(h.sections().get("worktree") ?? "");
			return next;
		};
		h.respond([
			() => {
				told.push(h.sections().get("worktree") ?? "");
				return call("write", { path: "pay.ts", content: "pay\n" });
			},
			then(script(`return await tools.${TOOLS.begin}({ take: ["pay.ts"] });`)),
			then(call("bash", { command: "pwd; cat pay.ts" })),
			then(call("read", { path: "pay.ts" })),
			then(script(`return await tools.${TOOLS.land}();`)),
			then(call("bash", { command: "git add -A && git commit -qm 'Add Apple Pay'" })),
			then(script(`return await tools.${TOOLS.land}();`)),
			then(script(`return await tools.${TOOLS.begin}();`)),
			then(fauxAssistantMessage("Done.")),
		]);
		await h.ask("Add Apple Pay.", context);
		const now = await asOwner(async (ctx) =>
			until((await ctx.get(Worktree, { session: h.session })).now, () => true, within("the worktree", ctx)),
		);
		const copy = join(dirname(root), ".worktrees/shop", now?.name ?? "");
		const [, moved = "", there = "", read, dirty = "", , landed = "", again = ""] = heard;
		assert.match(told[0] ?? "", new RegExp(TOOLS.begin));
		assert.match(told[2] ?? "", new RegExp(`worktree of ${root}, on the branch ${now?.branch}.*${TOOLS.land}`, "s"));
		assert.ok(moved.includes(`its own copy now: ${copy}, on the branch ${now?.branch}`), moved);
		assert.match(moved, /Moved here .*: pay\.ts\.\n.*not in this copy: theirs\.ts\./);
		assert.equal(there.trim(), `${copy}\npay`);
		assert.match(read ?? "", /pay/);
		assert.match(dirty, /1 file not committed\. Commit first\./);
		assert.match(landed, /1 commit on the main branch, pushed\./);
		assert.match(again, /its own copy already/);
		assert.equal(await git(root, "show", "origin/main:pay.ts"), "pay");
		assert.equal(await readFile(join(root, "pay.ts"), "utf8"), "pay\n");
		assert.equal(await git(root, "status", "--porcelain"), "?? theirs.ts");
		assert.equal(existsSync(join(copy, "theirs.ts")), false);
		// Its run over, the lists of sessions know that the work is out.
		await comes("the end of its work", () =>
			asServer(async (ctx) => {
				const kept = await (await ctx.get(TreeStore, {})).endings.one.page({ session: h.session }, 1, ctx);
				return kept.items[0]?.at === "landed";
			}),
		);
		await comes("its worker at rest", async () => (await h.host.registry(WorkerBusy, context)).value === 0);
		// Nobody else asks in the agent's name.
		await assert.rejects(
			asOwner(async (ctx) => (await ctx.get(AgentWorktree, { session: h.session })).land({}, ctx)),
		);
	} finally {
		await h.close(context);
		await close();
	}
});

it("says nothing of copies where there is no repository", async () => {
	const { t, root, place, close } = await openServer();
	const location = { ...(await place()), folder: dirname(root) as Awaited<ReturnType<typeof place>>["folder"] };
	const h = await testHarness(t, { plugins: PLUGINS, settings: "agent thing", location }, context);
	try {
		const heard: string[] = [];
		h.respond([
			script(`return await tools.${TOOLS.begin}();`),
			() => {
				heard.push(h.results().at(-1)?.text ?? "");
				return fauxAssistantMessage("Done.");
			},
		]);
		await h.ask("Look around.", context);
		assert.equal(h.sections().has("worktree"), false);
		assert.match(heard[0] ?? "", /isn't in a git repository/);
	} finally {
		await h.close(context);
		await close();
	}
});
