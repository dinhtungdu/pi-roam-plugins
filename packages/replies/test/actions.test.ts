// What a press on a pill does by itself, by Pi and by the plugins that offer theirs, on a repository: the changes, a file,
// a look in an hour, the next session, and work landed and put away. On a phone with Studio and on a
// desktop without. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; REPLIES_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	idOf,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Keeper } from "../../worktrees/keeper.ts";
import { SettingsKind } from "../../worktrees/settings.ts";
import { TreeStore } from "../../worktrees/store.ts";
import { Hub } from "../../worktrees/test/hub.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const BOX = "[data-coding-session] [data-message]";
const there = (selector: string) => `(document.querySelector(${JSON.stringify(selector)}) !== null)`;
const says = (text: string) => `document.body.textContent.includes(${JSON.stringify(text)})`;
const pill = (id: string) => `[data-tung-action="${id}"]`;
const PILLS = `JSON.stringify([...document.querySelectorAll("[data-tung-replies] fieldset:not([data-waits]) :is(button, a)")].map((one) => one.textContent))`;
const [CHANGES, FILE, NEXT] = ["tung.replies.changes", "tung.replies.file", "tung.replies.next"] as const;
const LAND = "tung.worktrees.land-away";
const SEND = "tung.worktrees.send";

async function world(phone: boolean, signal: AbortSignal) {
	const top = await realpath(await mkdtemp(join(tmpdir(), "replies-shop-")));
	const root = join(top, "shop");
	await mkdir(root);
	const git = async (folder: string, ...args: string[]) =>
		(await promisify(execFile)("git", ["-C", folder, ...args])).stdout.trim();
	await git(root, "init", "-q", "-b", "main");
	await git(root, "config", "user.name", "Ann");
	await git(root, "config", "user.email", "ann@example.com");
	await writeFile(join(root, "package.json"), '{ "name": "shop" }\n');
	await git(root, "add", ".");
	await git(root, "commit", "-qm", "The shop");
	const plugins = ["../", "../../worktrees/"].map(at);
	const page = await openPage(
		{
			plugins: [
				...plugins,
				...(phone || process.env.REPLIES_BESIDE === "studio" ? [at("../../studio/")] : []),
				TEST_MODEL_PROVIDER,
			],
			leaveOut: ["onboarding"],
			as: owner,
			viewport: phone ? PHONE : DESKTOP,
			colorScheme: "light",
		},
		context,
	);
	const { browser, server } = page;
	let closing: Promise<void> | undefined;
	const close = () => {
		closing ??= page.close(context);
		return closing;
	};
	// A test that ran out of time still waits in its page: closed, it ends, and the process with it.
	signal.addEventListener("abort", () => void close().catch(() => {}));
	const shot = async (name: string) => {
		if (process.env.REPLIES_SHOTS === undefined) return;
		await pause(900);
		const clip = await browser.evaluate<object>("({ x: 0, y: 0, width: innerWidth, height: innerHeight, scale: 2 })");
		const { data } = (await browser.call("Page.captureScreenshot", { format: "png", clip })) as { data: string };
		const file = `actions-${phone ? "phone" : "desktop"}-${name}.png`;
		await writeFile(join(process.env.REPLIES_SHOTS, file), Buffer.from(data, "base64"));
	};
	/** A session in the shop whose agent answers `script`, the first of which every request for replies gets. */
	const session = (name: string, script: readonly string[]): Promise<SessionId> =>
		server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const pi = await things.pi({}, ctx);
			const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
			const machines = await ctx.get(ThingsList, { workspace: pi, kind: ThisDevice.name, from: "" });
			const { rows } = await until(machines.list, (now) => now.rows.length > 0, within("this device", ctx));
			const location = { machine: rows[0]?.thing as string as MachineId, folder: root as FolderPath };
			const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
			const by = { kind: "person", person: page.as.person } as const;
			const input = { location: { kind: "folder", location }, model } as const;
			return sessionOf(
				(await makeWorkspace(things, SessionWorkspace, { workspace: pi, name, input, by }, ctx)).workspace,
			);
		}, context);
	const answersOf = (of: SessionId) =>
		server.host.root(
			async (ctx) =>
				(await (await ctx.get(SessionControl, { session: of })).answer({ entries: 60 }, ctx)).answers.length,
			context,
		);
	/** Said to `of` with no page: its answers are unread. */
	const tell = async (of: SessionId, times: number) => {
		for (let nth = 0; nth < times; nth++) {
			const before = await answersOf(of);
			const author = { kind: "person", person: page.as.person, name: page.as.name } as const;
			await server.host.root(
				async (ctx) =>
					(await ctx.get(SessionControl, { session: of })).send(
						{ text: "Go on.", author, requestId: crypto.randomUUID() },
						ctx,
					),
				context,
			);
			for (let tries = 0; (await answersOf(of)) === before; tries++) {
				assert.ok(tries < 200, "the agent answers");
				await pause(50);
			}
		}
	};
	const open = async (of: SessionId) => {
		await page.open(`/at/w/${of}?app=${CodingApp}`);
		await browser.wait(there(BOX));
	};
	const shows = async (...labels: string[]) => {
		const wanted = JSON.stringify(labels);
		for (let tries = 0; tries < 150 && (await browser.evaluate(PILLS)) !== wanted; tries++) await pause(100);
		assert.equal(await browser.evaluate(PILLS), wanted);
	};
	const press = async (id: string) => {
		await browser.evaluate(
			`document.querySelector(${JSON.stringify(pill(id))}).scrollIntoView({ inline: "center" })`,
		);
		await browser.click(pill(id));
	};
	const well = () => {
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	};
	return { page, browser, server, root, git, session, answersOf, tell, open, shows, press, shot, well, close };
}

/** Screenshots take a while. */
const timeout = process.env.REPLIES_SHOTS === undefined ? 45_000 : 110_000;

describe("a press on a pill", { concurrency: 2, skip: BROWSER_SKIP }, () => {
	for (const phone of [true, false]) {
		const where = phone ? "a phone" : "a desktop";
		it(`opens what there is, on ${where}`, { timeout }, async ({ signal }) => {
			const w = await world(phone, signal);
			const { browser } = w;
			try {
				await writeFile(join(w.root, "drawer.ts"), "export const drawer = 1;\n");
				await writeFile(join(w.root, "Report.md"), "# How it went\n\nFaster.\n");
				const steps = [{ do: FILE }, "Commit it", { do: CHANGES }];
				const own = await w.session("Cart", [
					JSON.stringify({ open: ["the commit"], close: null, replies: steps, key: null }),
					"It is faster now: what I measured is in `Report.md`. Nothing is committed yet.",
				]);
				await w.tell(own, 2);
				await w.open(own);
				await w.shows("Open Report.md", "Commit it", "See changes");
				await w.shot("row");
				const before = await w.answersOf(own);
				await w.press(FILE);
				await browser.wait(says("How it went"));
				await w.shot("file");
				await w.open(own);
				await w.shows("Open Report.md", "Commit it", "See changes");
				await w.press(CHANGES);
				await browser.wait(says("drawer.ts"));
				assert.equal(await w.answersOf(own), before, "nothing was said to the agent");
				w.well();
			} finally {
				await w.close();
			}
		});

		it(`goes to the next session that waits, on ${where}`, { timeout }, async (t) => {
			const w = await world(phone, t.signal);
			const { browser, page } = w;
			try {
				const other = await w.session("Export", ["Which orders shall it hold?", "And from when on?"]);
				// Read once, then answered with nobody there.
				await w.tell(other, 1);
				await w.open(other);
				await browser.wait(says("Which orders"));
				await pause(700);
				await page.open(`/?app=${CodingApp}`);
				await w.tell(other, 1);
				const steps = [{ do: NEXT }, { do: CHANGES }];
				const own = await w.session("Release", [
					JSON.stringify({ open: ["the build"], close: null, replies: steps, key: null }),
					"The build has started. It takes about forty minutes.",
				]);
				await w.tell(own, 2);
				await w.open(own);
				// Nothing is changed there, so nothing is offered to see.
				await w.shows("Next: Export");
				await w.shot("row-waiting");

				await w.press(NEXT);
				await browser.wait(there(`[data-coding-session="${other}"]`));
				w.well();
			} finally {
				await w.close();
			}
		});

		it(`lands finished work and puts the session away, on ${where}`, { timeout }, async ({ signal }) => {
			const w = await world(phone, signal);
			const { browser, server } = w;
			try {
				const own = await w.session("Drawer", [
					JSON.stringify({ open: [], close: "Put it on main, then archive this session", replies: [], key: null }),
					"The drawer is fixed and committed, not on main yet.",
				]);
				const copy = await server.host.root(async (ctx) => {
					await (await ctx.get(Keeper, {})).begin({ session: own }, ctx);
					const { items } = await (await ctx.get(TreeStore, {})).trees.one.page({ session: own }, 1, ctx);
					return items[0]?.path ?? "";
				}, context);
				await writeFile(join(copy, "drawer.ts"), "export const drawer = 2;\n");
				await w.tell(own, 1);
				await w.open(own);
				// Uncommitted it can be neither landed nor put away: the agent is asked.
				await w.shows("Put it on main, then archive this session");
				await w.git(copy, "add", ".");
				await w.git(copy, "commit", "-qm", "Fix the drawer");
				await w.tell(own, 1);
				await w.shows("Push and archive");
				await w.shot("land");
				// Nothing that goes wrong moves the row.
				const middles = `JSON.stringify([...document.querySelectorAll("[data-tung-replies] fieldset button, [data-studio-write]")].map((one) => { const { top, height } = one.getBoundingClientRect(); return top + height / 2; }))`;
				const were = await browser.evaluate<string>(middles);
				assert.equal(new Set(JSON.parse(were)).size, 1, "the pill and the keyboard's button stand on one line");
				if (phone)
					assert.equal(
						await browser.evaluate(
							`JSON.stringify(((of) => { const [a, b] = [of("[data-composer-field]"), of("[data-studio-write] svg")]; return [a.width === a.height, a.left + a.width / 2 - b.left - b.width / 2]; })((one) => document.querySelector(one).getBoundingClientRect()))`,
						),
						"[true,0]",
						"the keyboard's sign is in the middle of its circle",
					);
				// The server can't be reached: the person's to know, in the page's bar, in plain words.
				await w.git(w.root, "remote", "add", "origin", "https://no-such-host.invalid/shop.git");
				await w.press(LAND);
				await browser.wait(says("Can't reach the server. Check the connection, then try again."));
				await w.shot("offline");
				assert.equal(await browser.evaluate(middles), were);
				// The sign is in the middle of all its lines, with nothing that moves it from there.
				const note = `document.querySelector("[data-tung-done] [data-error-line]")`;
				assert.equal(
					await browser.evaluate(
						`getComputedStyle(${note}).alignItems + " " + getComputedStyle(${note}, "::before").marginBlock`,
					),
					"center 0px",
				);
				await w.git(w.root, "remote", "remove", "origin");
				// Git's own words are for the agent: the pill says it in two of ours, and a press hands them on.
				await w.git(w.root, "config", "rebase.backend", "none-such");
				await w.press(LAND);
				await w.shows("Couldn't pushFix it");
				await w.shot("failed");
				assert.equal(await browser.evaluate(middles), were);
				await w.git(w.root, "config", "--unset", "rebase.backend");
				await browser.click("[data-tung-replies] fieldset button");
				await browser.wait(says("Unknown rebase backend: none-such"));
				await w.shows("Push and archive");
				// Both sides changed the same file: the pill says so, and a press on it asks the agent.
				for (const [folder, words] of [
					[w.root, "theirs"],
					[copy, "ours"],
				] as const) {
					await writeFile(join(folder, "drawer.ts"), `${words}\n`);
					await w.git(folder, "add", ".");
					await w.git(folder, "commit", "-qm", `In ${words}`);
				}
				await w.press(LAND);
				await w.shows("Conflicts with mainFix it");
				await w.shot("conflict");
				assert.equal(await browser.evaluate(middles), were);
				await browser.click("[data-tung-replies] fieldset button");
				await browser.wait(says("resolve the conflicts in drawer.ts"));
				await w.shot("asked");
				await w.git(w.root, "reset", "-q", "--hard", "HEAD~1");
				await w.git(copy, "reset", "-q", "--hard", "HEAD~1");
				await w.shows("Push and archive");
				const before = await w.answersOf(own);
				await w.press(LAND);
				await browser.wait(there("[data-tung-done-undo]"));
				assert.match(
					await browser.evaluate(`document.querySelector("[data-tung-done]").textContent`),
					/^On main and archived\s*Undo$/,
				);
				await w.shot("landed");
				assert.equal(await w.git(w.root, "log", "-1", "--format=%s", "main"), "Fix the drawer");
				assert.equal(await browser.evaluate(there(`[data-coding-session="${own}"]`)), false);
				await browser.click("[data-tung-done-undo]");
				await browser.wait(there(`[data-coding-session="${own}"]`));
				assert.equal(await w.answersOf(own), before);
				// Back, its work is out: only the Archive is left.
				await w.shows("Archive");
				await w.shot("done");
				w.well();
			} finally {
				await w.close();
			}
		});
	}

	it(
		"opens the pull request where work goes out by one, and offers the Archive only once it is merged",
		{ timeout },
		async ({ signal }) => {
			const w = await world(true, signal);
			const { browser, server } = w;
			const { PATH } = process.env;
			try {
				process.env.PATH = new Hub(dirname(w.root), w.root).path;
				const own = await w.session("Menu", [
					JSON.stringify({ open: [], close: null, replies: [], key: null }),
					"The menu is there and committed.",
				]);
				const copy = await server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const pi = await things.pi({}, ctx);
					const settings = await ctx.get(ThingsList, { workspace: pi, kind: SettingsKind.name, from: "here" });
					const { rows } = await until(settings.list, (now) => now.rows.length > 0, within("the settings", ctx));
					const thing = rows[0] === undefined ? undefined : idOf(SettingsKind, rows[0]);
					assert.ok(thing);
					await withTicks(await ctx.get(SettingsKind.contract, { workspace: pi, thing }), "edit")?.change(
						{ pulls: true },
						ctx,
					);
					await (await ctx.get(Keeper, {})).begin({ session: own }, ctx);
					const { items } = await (await ctx.get(TreeStore, {})).trees.one.page({ session: own }, 1, ctx);
					return items[0]?.path ?? "";
				}, context);
				await w.tell(own, 1);
				await w.open(own);
				await w.shows("Archive");
				await writeFile(join(copy, "menu.ts"), "menu\n");
				await w.git(copy, "add", ".");
				await w.git(copy, "commit", "-qm", "Add a menu");
				await w.open(own);
				// Suggested as Archive while there was nothing to ship.
				await w.shows("Open pull request");
				await w.press(SEND);
				await browser.wait(says("In pull request #12"));
				await browser.wait(`!${there(`[data-tung-action="${SEND}"]`)}`);
				await w.shot("sent");
				// Its review can still bring it work: no way into the Archive until it is merged.
				await w.open(own);
				await pause(2_000);
				assert.equal(await browser.evaluate(there("[data-tung-action]")), false);
				const head = await w.git(copy, "rev-parse", "HEAD");
				await server.host.root(
					async (ctx) => (await ctx.get(Keeper, {})).merge({ session: own, number: 12, head }, ctx),
					context,
				);
				await w.open(own);
				await w.shows("Archive");
				await w.shot("merged");
				w.well();
			} finally {
				await w.close();
				process.env.PATH = PATH;
			}
		},
	);
});
