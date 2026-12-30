// A project's work tried on a real project, as a person meets it: they open the project on a phone, say what they want, and
// Claude does it, has it proven and answers. `docs/proof.md` says what came of it. It uses the plan of whoever runs it, so
// nothing runs it by itself: `node … test/on-projects.ts <the project's folder> <folder for what comes of it> "<what to ask for>"`.
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { ids, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { make } from "../../claude-agent/test/pi.ts";
import { sharp } from "./film.ts";
import { git, pause, pluginsWith } from "./world.ts";

const LONGEST = 50 * 60_000;
const [, , folder = "", to = "", asked = ""] = process.argv;
const out = resolve(to);
await mkdir(out, { recursive: true });
const from = Date.now();
const lines: string[] = [];
const say = async (text: string) => {
	lines.push(`${String(Math.round((Date.now() - from) / 1000)).padStart(5)} s  ${text}`);
	console.log(lines.at(-1));
	await writeFile(join(out, "log.txt"), `${lines.join("\n")}\n`);
};

const plugins = pluginsWith(["checks", "drive", "claude-agent", "studio", "replies"]);
const opened = await openPage({ plugins, as: owner, viewport: PHONE, colorScheme: "light" }, context);
const { browser, server } = opened;
const close = () => opened.close(context);
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => void close().finally(() => process.exit(1)));
try {
	const provider = await make(server, opened.as);
	const place = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const model = { provider: provider as never, model: ids.model("claude-opus-5-6"), thinking: "medium" } as const;
		const made = {
			workspace: await things.pi({}, ctx),
			name: resolve(folder).split("/").at(-1) ?? "",
			input: { folder: resolve(folder) as never, model },
			by: { kind: "person", person: opened.as.person } as const,
		};
		return (await makeWorkspace(things, Project, made, ctx)).workspace;
	}, context);
	await sharp(browser);
	const before = await git(folder, "rev-parse", "HEAD");
	await opened.open(`/at/w/${place}?app=${CodingApp}`);
	await browser.wait(`document.querySelector("[data-tung-home] [data-message]") !== null`);
	await browser.type("[data-tung-home] [data-message]", asked);
	await browser.settled("[data-tung-home] [data-composer-send]");
	await browser.click("[data-tung-home] [data-composer-send]");
	let was = "";
	let quiet = Date.now();
	let shots = 0;
	while (Date.now() - from < LONGEST) {
		await pause(3_000);
		// What stands before the person, without how long it has stood there.
		const now = (
			await browser.evaluate<string>(
				`(document.querySelector("[data-coding-main], main") ?? document.body).innerText`,
			)
		)
			.replace(/\b\d+ ?(?:s|sec|min|m|h)\b/g, "")
			.replace(/\s+/g, " ");
		if (now !== was) {
			await say(now.slice(-900));
			await browser.screenshot(join(out, `${String(++shots).padStart(2, "0")}.png`));
			was = now;
			quiet = Date.now();
		}
		const states = await browser.evaluate<string[]>(
			`[...document.querySelectorAll("[data-tung-piece]")].map((one) => one.dataset.state ?? "")`,
		);
		if (
			states.length > 0 &&
			states.every((one) => /done|needs|stopped|failed/.test(one)) &&
			Date.now() - quiet > 60_000
		)
			break;
		if (Date.now() - quiet > 15 * 60_000) break;
	}
	await opened.open(`/at/w/${place}?app=${CodingApp}`);
	await pause(3_000);
	await browser.screenshot(join(out, "home.png"));
	if (await browser.evaluate(`document.querySelector("[data-tung-group] [data-tung-piece-more]") !== null`)) {
		await browser.evaluate(`document.querySelector("[data-tung-group] [data-tung-piece-more]").click()`);
		await pause(3_000);
		await browser.screenshot(join(out, "sheet.png"));
		await say(
			await browser.evaluate<string>(`document.querySelector("[data-tung-piece-sheet]")?.innerText ?? "no sheet"`),
		);
	}
	await say(`on main since: ${await git(folder, "log", "--oneline", `${before}..HEAD`)}`);
	await say(`page errors: ${JSON.stringify(browser.errors)}`);
} catch (error) {
	await say(`== it broke: ${error instanceof Error ? error.stack : String(error)}`);
	process.exitCode = 1;
} finally {
	await close();
	process.exit();
}
