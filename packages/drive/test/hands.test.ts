// The driving program on four small projects of the kinds people have, and what is left when it is ended in the middle:
// nothing. Skipped without PI_ROAM_BROWSER_TESTS=1 and a Chromium in Playwright's folder; DRIVE_SHOTS=<folder> keeps
// the pictures and films.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, cp, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { ffmpegOn } from "../hands/film.ts";
import type { Went } from "../hands/shapes.ts";
import { type ByHand, pause, planned, runsIn, SKIP } from "./by-hand.ts";
import { FILES, project } from "./projects.ts";

const WEB = planned("web", { run: ["npm run dev"], shows: "Allotment" });
const COMMAND = planned("command", { open: "packlist --help", shows: "packlist" });
const SERVICE = planned("service", { run: ["npm start"], open: "/health", shows: "up" });
const LIBRARY = planned("library");

const fine = (steps: readonly Went[]) =>
	assert.deepEqual(
		steps.filter(({ ok }) => !ok).map(({ did, why }) => `${did}: ${why}`),
		[],
	);
const kept = async (name: string, run: ByHand) => {
	if (process.env.DRIVE_SHOTS !== undefined)
		await cp(run.kept, join(process.env.DRIVE_SHOTS, name), { recursive: true });
};

describe("driving an app by hand", { skip: SKIP, concurrency: 2 }, () => {
	let runs: Awaited<ReturnType<typeof runsIn>>;
	before(async () => {
		runs = await runsIn();
	});
	after(() => runs.gone());
	const at = async (
		files: Readonly<Record<string, string>>,
		does: (p: Awaited<ReturnType<typeof project>>) => Promise<void>,
	) => {
		const p = await project(files);
		try {
			await does(p);
		} finally {
			await p.gone();
		}
	};
	const ready = async (run: ByHand) => {
		const { ready: doctor, failed, screen = [] } = await run.said;
		assert.equal(failed, undefined);
		assert.ok(doctor !== undefined);
		return { doctor, screen };
	};

	it("uses a page as a person does, and shows what happened underneath", async () =>
		at(FILES.web, async (p) => {
			await p.write("page.html", FILES.web["page.html"].replace("Plant it", "Plant it now"));
			const run = await runs.begin(p.root, WEB);
			const { doctor, screen } = await ready(run);
			assert.equal(doctor.name, "Allotment");
			assert.equal(doctor.changed, 1);
			assert.deepEqual(doctor.leftOut, [".env"], "secrets stay where they are");
			assert.ok(screen.includes("button “Plant it now”"), screen.join("\n"));
			const { steps } = await run.use([
				{ type: "North side", into: "Bed" },
				{ choose: "Leeks", from: "Plant" },
				{ type: "sesame77", into: "Gate code" },
				{ press: "Plant it now" },
				{ wait: "Leeks in North side" },
				{ look: "rows", at: "data/beds.db", query: "SELECT name, plant FROM beds" },
				{ show: "desktop" },
				{ show: "dark" },
				{ type: "South side", into: "Bed" },
				{ keys: "Enter" },
				{ press: "Remove", in: "South side" },
				{ answer: true },
				{ wait: "South side", gone: true },
				{ go: "reload" },
			]);
			fine(steps);
			const pressed = steps[3];
			assert.ok(pressed?.under.includes("POST /api/beds → 201"), pressed?.under.join("\n"));
			assert.ok(pressed?.appeared.includes("Leeks in North side"));
			assert.match(steps[5]?.answer ?? "", /1 rows\n\{"name":"North side","plant":"Leeks"\}/);
			assert.match(
				steps[10]?.appeared[0] ?? "",
				/question over the page “Remove Leeks\?”|question over the page “Remove Beans\?”/,
			);
			assert.ok(
				steps.at(-1)?.under.some((line) => line.includes("fonts.googleapis.com") && line.includes("kept from it")),
			);
			const missed = await run.use([{ press: "Remove it" }, { press: "Plant it now" }]);
			assert.equal(missed.steps.length, 1, "it stops at what can't be done");
			assert.match(missed.steps[0]?.why ?? "", /Nothing here is called “Remove it”\. There is: .*“Plant it now”/);
			const before = await run.alive();
			const record = await run.stop();
			await run.over;
			await kept("web", run);
			assert.equal(record.over?.left, 0);
			assert.equal(record.steps.length, 16);
			assert.equal(JSON.stringify(record).includes("sesame77"), false, "no password in what is kept");
			for (const { picture, n } of record.steps.filter(({ n }) => n !== 12))
				assert.ok((await stat(picture)).size > 5_000, `${n}`);
			if (ffmpegOn(process.env.PATH ?? "") !== undefined) {
				assert.ok((await stat(record.film)).size < 3 << 20);
				const { stdout } = await promisify(execFile)("ffprobe", [
					"-v",
					"error",
					"-show_entries",
					"stream=codec_name,pix_fmt,duration",
					"-of",
					"csv=p=0",
					record.film,
				]);
				const [, seconds] = /^h264,yuv420p,([\d.]+)$/.exec(stdout.trim()) ?? [];
				assert.ok(
					Number(seconds) > 7 && Number(seconds) < 80,
					`what any phone plays, with every step in it: ${stdout}`,
				);
			}
			assert.deepEqual(await run.left(before), []);
			assert.equal(await p.git("status", "--porcelain"), "M page.html", "the project is as it was");
		}));

	it("answers a command line tool that asks back, and one that fails", async () =>
		at(FILES.command, async (p) => {
			const run = await runs.begin(p.root, COMMAND);
			await ready(run);
			const { steps, screen } = await run.use([
				{ run: "packlist add warm socks" },
				{ run: "packlist list" },
				{ run: "packlist new" },
				{ type: "Bergen\n" },
				{ type: "4" },
				{ keys: "Enter" },
				{ wait: "A list for Bergen, 4 days." },
				{ run: "packlist fly" },
				{ look: "file", at: "~/home/.packlist" },
			]);
			fine(steps);
			assert.equal(steps[1]?.answer, "It ended with 0.\nwarm socks");
			assert.match(steps[2]?.answer ?? "", /It goes on and waits/);
			assert.equal(steps[7]?.answer, "It ended with 2.\nI don't know fly");
			assert.equal(steps[8]?.answer, "warm socks\n");
			assert.ok(screen.includes("How many days? 4"));
			const before = await run.alive();
			assert.equal((await run.stop()).over?.left, 0);
			await run.over;
			await kept("command", run);
			assert.deepEqual(await run.left(before), []);
		}));

	it("asks a service that has a port of its own mind, which reaches nothing else", async () =>
		at(
			{
				...FILES.service,
				"index.js": FILES.service["index.js"].replace(
					'"https://example.com"',
					'"http://localhost:" + process.env.OTHER',
				),
			},
			async (p) => {
				// Another program of the person's, on this machine before.
				const other = createServer((_request, response) => response.end("private"));
				await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
				const { port } = other.address() as { port: number };
				const run = await runs.begin(p.root, { ...SERVICE, env: { OTHER: String(port) } });
				try {
					const { doctor } = await ready(run);
					assert.equal(doctor.address, "http://localhost:4101");
					const { steps } = await run.use([
						{ request: "/tides", method: "POST", body: '{"at":"Dover","high":6.4}' },
						{ request: "/tides" },
						{ request: "/out" },
						{ look: "log" },
					]);
					fine(steps);
					assert.match(steps[1]?.answer ?? "", /^200\n[\s\S]*"Dover"/);
					if (doctor.apart === "closed")
						assert.match(steps[2]?.answer ?? "", /EPERM/, "another program's port is closed to it");
					const before = await run.alive();
					assert.equal((await run.stop()).over?.left, 0);
					await run.over;
					await kept("service", run);
					assert.deepEqual(await run.left(before), []);
				} finally {
					other.close();
				}
			},
		));

	it("sees a library's fault as it was, and the same steps after the fix", async () =>
		at(FILES.library, async (p) => {
			await p.write(
				"index.js",
				FILES.library["index.js"].replace('normalize("NFD")', 'normalize("NFD").replace(/\\p{M}/gu, "")'),
			);
			const steps = [
				{ write: "try.mjs", text: 'import { slug } from "slugs";\nconsole.log(slug("Crème brûlée, twice!"));\n' },
				{ run: "node try.mjs" },
			];
			const answers: (string | undefined)[] = [];
			for (const version of ["HEAD", ""]) {
				const run = await runs.begin(p.root, LIBRARY, { at: version });
				const { doctor } = await ready(run);
				assert.equal(doctor.changed, version === "" ? 1 : 0);
				const used = await run.use(steps);
				fine(used.steps);
				answers.push(used.steps[1]?.answer);
				assert.equal((await run.stop()).over?.left, 0);
				await run.over;
				await kept(`library-${version || "now"}`, run);
			}
			assert.deepEqual(answers, ["It ended with 0.\ncre-me-bru-le-e-twice", "It ended with 0.\ncreme-brulee-twice"]);
		}));

	it("runs the copy's own files from an environment of Python's that points to the project", async () =>
		at({ "tide.txt": "as it was\n", ".gitignore": ".venv\n" }, async (p) => {
			// As `uv sync` and `pip install -e` leave it: whole paths to where the project is.
			await p.write(".venv/bin/tide", `#!/bin/sh\nexec cat "${p.root}/tide.txt"\n`);
			await chmod(join(p.root, ".venv/bin/tide"), 0o755);
			await p.write(".venv/lib/python3.15/site-packages/__editable__.tide.pth", p.root);
			await p.write("tide.txt", "as it is\n");
			const plan = planned("command", { open: "tide" });
			for (const [version, says] of [
				["HEAD", "as it was"],
				["", "as it is"],
			] as const) {
				const run = await runs.begin(p.root, plan, { at: version });
				await ready(run);
				const { steps } = await run.use([
					{ run: "tide" },
					{ run: `${p.root}/.venv/bin/tide` },
					{ look: "file", at: ".venv/lib/python3.15/site-packages/__editable__.tide.pth" },
				]);
				fine(steps);
				assert.equal(steps[0]?.answer, `It ended with 0.\n${says}`);
				assert.equal(steps[1]?.answer, `It ended with 0.\n${says}`, "also called by where it is in the project");
				assert.equal(steps[2]?.answer, ".", "the copy's folder, not the project's");
				assert.equal((await run.stop()).over?.left, 0);
				await run.over;
			}
		}));

	it("presses what a style makes larger by drawing over it, and not what another's lies over", async () =>
		at(
			{
				"index.html": `<!doctype html><title>Tides</title><style>
li{position:relative}li a::after{content:"";position:absolute;inset:0}
#tall{position:relative;height:90px}#tall::before{content:"";position:absolute;inset:0;z-index:2}</style>
<ul><li><a href="#high" onclick="this.textContent = 'Pressed'">High water</a> 12</li></ul>
<div id="tall"><button>Low water</button></div>`,
			},
			async (p) => {
				const run = await runs.begin(p.root, planned("web", { run: ["{static}"] }));
				await ready(run);
				fine((await run.use([{ press: "High water" }, { wait: "Pressed" }])).steps);
				const [covered] = (await run.use([{ press: "Low water" }])).steps;
				assert.match(covered?.why ?? "", /can't be pressed: .* lies over it/);
				await run.stop();
				await run.over;
			},
		));

	it("lets a page hear a made-up microphone, without a question", async () =>
		at(
			{
				"index.html": `<!doctype html><title>Ears</title><button onclick="navigator.mediaDevices.getUserMedia({ audio: true }).then((heard) => { this.textContent = heard.getAudioTracks()[0].label; }, (error) => { this.textContent = error.name; })">Listen</button>`,
			},
			async (p) => {
				const run = await runs.begin(p.root, planned("web", { run: ["{static}"] }));
				await ready(run);
				fine((await run.use([{ press: "Listen" }, { wait: "Fake" }])).steps);
				await run.stop();
				await run.over;
			},
		));

	it("says why an app can't be used, in the app's own words, and leaves nothing", async () => {
		const broken = [
			[{ "server.js": 'throw new Error("no beds today");' }, /ended by itself \(1\)[\s\S]*no beds today/],
			[
				{ "page.html": "<!doctype html><title>Allotment</title><script>nope()</script>" },
				/the page stays empty[\s\S]*nope is not defined/,
			],
		] as const;
		for (const [files, why] of broken)
			await at({ ...FILES.web, ...files }, async (p) => {
				const run = await runs.begin(p.root, { ...WEB, shows: "" });
				const alive = await run.alive();
				assert.match((await run.said).failed ?? "", why);
				await run.over;
				assert.deepEqual(await run.left(alive), []);
				assert.equal((await run.record()).over?.why, "failed");
			});
	});

	// A program that leaves its starter, its group and its folder, as a careless one does.
	const LEAVES = `import { spawn } from "node:child_process";\nspawn("sleep", ["611"], { detached: true, cwd: "/", stdio: "ignore" }).unref();\n`;
	const kill = (pid: number) => {
		try {
			process.kill(pid, "SIGKILL");
		} catch {
			// Gone already, with the other.
		}
	};
	const ends = {
		"its command is ended, as by a stop or a limit": async (run: ByHand) => process.kill(-run.front, "SIGTERM"),
		"its command is killed, as when Pi crashes": async (run: ByHand) => kill(run.front),
		"the run behind it is killed": async (run: ByHand) => kill((await run.alive()).holder.pid),
		"both are killed, and the next start sweeps": async (run: ByHand) => {
			const { holder } = await run.alive();
			kill(run.front);
			kill(holder.pid);
			await pause(100);
			await runs.sweep();
		},
	};
	// Two of these tests run beside each other, so the service takes the port it is given.
	const tides = {
		...FILES.service,
		"index.js": FILES.service["index.js"].replace("4101,", "Number(process.env.PORT),"),
	};
	const kinds = [
		[{ ...FILES.web, "server.js": LEAVES + FILES.web["server.js"] }, WEB, { wait: "never comes" }],
		[FILES.command, COMMAND, { run: "sleep 60", seconds: 60 }],
		[tides, SERVICE, { wait: "never comes" }],
		[FILES.library, LIBRARY, { run: "sleep 60", seconds: 60 }],
	] as const;
	for (const [n, [name, end]] of Object.entries(ends).entries())
		it(`leaves nothing when ${name}, in the middle of a step`, async () => {
			// Each kind of app is met by each end over the four tests, and the page's by every one.
			for (const [files, plan, step] of [kinds[0], kinds[1 + (n % 3)]] as const)
				await at(files, async (p) => {
					const run = await runs.begin(p.root, plan);
					await ready(run);
					const using = run.use([step]).catch(() => undefined);
					await pause(1_500);
					const alive = await run.alive();
					assert.ok(alive.known.length > 2, "there is something to leave behind");
					await end(run);
					await run.over;
					await using;
					for (let looks = 0; (await run.left(alive)).length > 0 && looks < 40; looks++) await pause(250);
					assert.deepEqual(await run.left(alive), []);
					assert.equal((await run.record()).over?.left, 0);
				});
		});

	it("ends in the middle of its start too, and by itself when nobody uses it", async () => {
		await at(FILES.web, async (p) => {
			const slow = await runs.begin(p.root, { ...WEB, prepare: ["sleep 60"] });
			const alive = await slow.alive();
			await pause(900);
			process.kill(-slow.front, "SIGTERM");
			await slow.over;
			for (let looks = 0; (await slow.left(alive)).length > 0 && looks < 40; looks++) await pause(250);
			assert.deepEqual(await slow.left(alive), []);

			const idle = await runs.begin(p.root, WEB, { idle: 1_200 });
			await ready(idle);
			const before = await idle.alive();
			await idle.over;
			assert.equal((await idle.record()).over?.why, "idle");
			assert.deepEqual(await idle.left(before), []);
		});
	});

	it("keeps an app from writing anywhere else, and from what is the person's", async () =>
		at(
			{
				...FILES.library,
				"try.sh": `echo x > "${homedir()}/.drive-was-here" && echo wrote; ls "${homedir()}/.ssh" && echo read; echo "home is $HOME"; kill -0 ${process.pid} && echo reached\n`,
			},
			async (p) => {
				const run = await runs.begin(p.root, LIBRARY);
				const { doctor } = await ready(run);
				if (doctor.apart === "closed") {
					const { steps } = await run.use([{ run: "sh try.sh" }]);
					const said = steps[0]?.answer ?? "";
					assert.doesNotMatch(said, /^(wrote|read|reached)$/m);
					assert.match(said, /home is ~\/home/);
				}
				await writeFile(join(p.root, "later.txt"), "");
				assert.equal((await run.stop()).over?.left, 0);
				await run.over;
			},
		));
});
