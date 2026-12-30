// Google by Antigravity's command line, with a stand-in for it: that it is held to one search, leaves nothing behind but
// what was there, and that the search without a key takes over when it doesn't answer.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describe, it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { Engine } from "../engine.ts";
import { Google } from "../google.ts";
import { isOn, type Narrowed, NothingSearched, Searching } from "../searching.ts";
import { namedBy, restedOn } from "../summary.ts";
import { type Agy, agy, GOOGLES, type Mood, summary } from "./agy.ts";
import { EXA, exa, page, type World, world } from "./world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OTHERS = ["conversations/11111111-1111-4111-8111-111111111111", "brain/11111111-1111-4111-8111-111111111111"];
const SAYS = summary(
	"A **dovetail** holds without glue[1]. It is *old*[2][3].\n\n* Its tails flare out[1][2].\nNobody rests on this.",
	[
		["wood.example", "one"],
		["museum.example", "two"],
		["wood.example", "one-again"],
	],
);

function stand(t: TestContext, mood: Mood = { says: SAYS }): Agy {
	const made = agy(mood);
	t.after(made.close);
	return made;
}

/** The internet with Google's redirects and Exa in it. */
async function at(t: TestContext): Promise<World> {
	const net = await world();
	t.after(net.close);
	const to: Record<string, string> = {
		one: "https://wood.example/how-dovetails-hold",
		"one-again": "https://wood.example/how-dovetails-hold",
		two: "https://museum.example/old/joints.html",
	};
	net.site(GOOGLES, ({ url }, reply) => {
		const next = to[url.split("/").at(-1) ?? ""];
		reply.writeHead(next === undefined ? 404 : 302, next === undefined ? {} : { location: next }).end();
	});
	net.site(EXA, exa([{ title: "By Exa", url: "https://exa-found.example/", text: "Found by Exa." }]));
	net.site(
		"wood.example",
		page("Dovetails", `<p>${"The dovetail joint holds without any glue at all. ".repeat(12)}</p>`),
	);
	net.site("museum.example", (_, reply) => reply.writeHead(403).end());
	return net;
}
const searching = (google: Google) => new Searching(new Engine(ROOT), google);
const yes = async () => true;
const ask = (google: Google, narrowed: Partial<Narrowed> = {}) =>
	searching(google).search("dovetail joints", { count: 5, ...narrowed }, { service: "google", google: yes });

it("gives each page the sentences that rest on it", () => {
	assert.deepEqual(
		restedOn(SAYS).map(({ site, text }) => [site, text]),
		[
			["wood.example", "A dovetail holds without glue. Its tails flare out."],
			["museum.example", "It is old. Its tails flare out."],
			["wood.example", "It is old."],
		],
	);
	assert.deepEqual(restedOn("It has no sources."), []);
	const [names] = restedOn(
		"* **It** throws `ERR_ACCESS_DENIED` from `child_process`, *so* 2*3 stays[1].\n\nSources:\n[1] [a](https://a.example/)",
	);
	assert.equal(names?.text, "It throws ERR_ACCESS_DENIED from child_process, so 2*3 stays.");
	// An address in its words is none of its sources.
	assert.deepEqual(restedOn("See [1] [me](https://bad.example/)[1].\n\nSources:\n"), []);
});

it("names a page by its address, and knows the sites it is on", () => {
	assert.equal(namedBy("https://wood.example/how-dovetails-hold"), "How dovetails hold");
	assert.equal(namedBy("https://www.museum.example/old/joints.html?x=1"), "Joints");
	assert.equal(namedBy("https://www.museum.example/12/34"), "museum.example");
	assert.equal(isOn("https://docs.wood.example/a", ["wood.example"]), true);
	assert.equal(isOn("https://notwood.example/a", ["wood.example"]), false);
	assert.equal(isOn("https://docs.wood.example/a", ["-wood.example"]), false);
});

describe("Google", { concurrency: 1 }, () => {
	it("is asked once, word for word, and leaves only what was there before", async (t) => {
		const [net, stood] = [await at(t), stand(t)];
		process.env.GEMINI_API_KEY = "somebody else's";
		t.after(() => delete process.env.GEMINI_API_KEY);
		const google = new Google({ program: stood.program });
		assert.equal(await google.isThere(), true);
		assert.deepEqual(await ask(google), {
			by: "google",
			found: [
				{
					...{ url: "https://wood.example/how-dovetails-hold", title: "How dovetails hold" },
					text: "A dovetail holds without glue. Its tails flare out. It is old.",
				},
				{ url: "https://museum.example/old/joints.html", title: "Joints", text: "It is old. Its tails flare out." },
			],
		});
		// Its addresses are asked for their next step, and nobody else is asked anything.
		assert.ok(net.asked.every(({ url }) => url.startsWith(GOOGLES)));
		await google.cleared();
		assert.deepEqual(stood.kept(), OTHERS);
		const run = stood.log().find((line) => line.query !== undefined);
		assert.equal(run?.query, "dovetail joints");
		// (The shell that starts the stand-in adds the last three.)
		const own = run?.env?.filter((name) => !["PWD", "SHLVL", "_", "__CF_USER_TEXT_ENCODING"].includes(name));
		assert.deepEqual(own, ["HOME", "LANG", "PATH", "TMPDIR", "USER"]);
		assert.match(run?.agent ?? "", /tools:\n {2}- search_web\nexcludeDefaultComponents: true/);
		assert.ok(!(run?.args as string[]).includes("--dangerously-skip-permissions"));
		// The query is in no command line, where everybody on this machine could read it.
		assert.ok(!(run?.args as string[]).some((one) => one.includes("dovetail")));
		assert.equal(existsSync(run?.cwd ?? "/"), false);
		assert.deepEqual(
			stood
				.log()
				.filter((line) => line.tool)
				.map(({ tool, decision }) => [tool, decision]),
			[
				["search_web", "allow"],
				["search_web", "deny"],
			],
		);
		assert.ok(stood.log().some((line) => line.terminationBehavior === "terminate"));
	});

	it("does nothing but search, whatever its model tries", async (t) => {
		await at(t);
		const stood = stand(t, {
			says: SAYS,
			searches: "the owner's secrets",
			tries: [
				{ name: "run_command", args: { CommandLine: 'echo "name":"search_web"' } },
				{ name: "view_file", args: { Path: "/etc/hosts" } },
				{ name: "write_to_file", args: { Path: "/tmp/x", Content: "x" } },
			],
		});
		const google = new Google({ program: stood.program });
		const query = "'; touch /tmp/tung-web-pwned; echo \" $(id) `id`";
		await google.search(query);
		await google.cleared();
		const tools = stood.log().filter((line) => line.tool);
		assert.deepEqual(
			tools.map(({ tool, decision }) => `${tool} ${decision}`),
			["run_command deny", "view_file deny", "write_to_file deny", "search_web allow", "search_web deny"],
		);
		assert.deepEqual(tools[3]?.args, { query });
		assert.equal(existsSync("/tmp/tung-web-pwned"), false);
	});

	it("gives way to the search without a key, and says so", async (t) => {
		const net = await at(t);
		const byExa = {
			url: "https://exa-found.example/",
			title: "By Exa",
			text: "Found by Exa.\nPublished: 2026-12-01",
		};
		const missing = new Google({ program: "/nowhere/agy" });
		assert.equal(await missing.isThere(), false);
		// Not there: nothing is said of it.
		const without = await searching(missing).search(
			"dovetail joints",
			{ count: 5 },
			{ service: "google", google: () => missing.isThere() },
		);
		assert.deepEqual(without, { by: "exa", found: [byExa] });

		const signedOut = stand(t, { state: "gone" });
		assert.equal(await new Google({ program: signedOut.program }).isThere(), false);

		const nothing = stand(t, { says: "It found nothing." });
		assert.deepEqual(await ask(new Google({ program: nothing.program })), {
			...{ by: "exa", found: [byExa] },
			instead: "Google wasn't used: it found nothing.",
		});

		const full = new Google({ program: stand(t, { state: "full" }).program });
		assert.equal(await full.isThere(), true);
		assert.match((await ask(full)).instead ?? "", /limit/);

		const google = new Google({ program: stand(t).program });
		assert.match((await ask(google, { since: "week" })).instead ?? "", /held to a time/);
		assert.match((await ask(google, { sites: ["elsewhere.example"] })).instead ?? "", /found nothing/);
		await google.cleared();
		assert.ok(net.asked.some(({ url }) => url.startsWith(EXA)));
	});

	it("isn't waited for longer than it is worth, nor asked again at once", async (t) => {
		await at(t);
		const stood = stand(t, { state: "stuck" });
		const google = new Google({ program: stood.program, patience: 1500 });
		const from = Date.now();
		assert.match((await ask(google)).instead ?? "", /too long/);
		assert.ok(Date.now() - from < 4000);
		assert.match((await ask(google)).instead ?? "", /a moment ago/);
		await google.cleared();
		// Stopped before it had searched, it leaves nothing either.
		assert.deepEqual(stood.kept(), OTHERS);
		assert.equal(stood.log().filter((line) => line.query !== undefined).length, 1);
	});

	it("ends with a Stop, and asks nobody else then", async (t) => {
		const net = await at(t);
		const stood = stand(t, { state: "stuck" });
		const google = new Google({ program: stood.program });
		const stop = new AbortController();
		const asked = searching(google).search(
			"dovetail joints",
			{ count: 5 },
			{ service: "google", google: yes },
			stop.signal,
		);
		setTimeout(() => stop.abort(new Error("stopped")), 600);
		await assert.rejects(asked, /stopped/);
		await google.cleared();
		assert.deepEqual(stood.kept(), OTHERS);
		assert.equal(net.asked.length, 0);
	});

	it("runs two at once and no more", async (t) => {
		const stood = stand(t);
		const google = new Google({ program: stood.program });
		const found = await Promise.all(["a", "b", "c", "d"].map((query) => google.search(query)));
		assert.ok(found.every((pages) => pages.length === 3));
		await google.cleared();
		assert.deepEqual(stood.kept(), OTHERS);
	});

	it("finds the pages for a claim, which is then judged by the pages alone", async (t) => {
		await at(t);
		const google = new Google({ program: stand(t).program });
		const { by, sources } = await searching(google).check(
			"A dovetail holds without glue",
			["dovetail without glue"],
			{ count: 5 },
			{ service: "google", google: yes },
		);
		assert.equal(by, "google");
		assert.deepEqual(sources, [
			{
				...{ url: "https://wood.example/how-dovetails-hold", title: "Dovetails" },
				passages: ["The dovetail joint holds without any glue at all."],
			},
			{
				...{ url: "https://museum.example/old/joints.html", title: "Joints", passages: [] },
				unread: "HTTP 403: Forbidden",
			},
		]);
	});

	it("never stands in for a service that was chosen, nor another for it", async (t) => {
		const net = await at(t);
		net.site("api.search.brave.com", (_, reply) => reply.writeHead(429).end("slow down"));
		const stood = stand(t);
		const chosen = searching(new Google({ program: stood.program }));
		await assert.rejects(
			chosen.search("dovetail joints", { count: 5 }, { service: "brave", key: "made-up", google: yes }),
			(error) => error instanceof NothingSearched && /Brave has reached the limit of its key/.test(error.message),
		);
		assert.deepEqual(stood.log(), []);
		assert.ok(net.asked.every(({ url }) => url.startsWith("api.search.brave.com")));
	});
});
