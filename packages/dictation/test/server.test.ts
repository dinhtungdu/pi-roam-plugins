// Pi's own server with nobody's page open: what is to be sent goes on after a restart, once, and is sent only where its
// person may still write. The ears are the test's own (`ears.ts`).
import assert from "node:assert/strict";
import { it } from "node:test";
import { says, started } from "./ears.ts";

const { BACKGROUND_CONTEXT: context, sessionOf } = await import("@earendil-works/pi-roam/v1");
const { inputAuthor } = await import("@earendil-works/pi-roam/v1/harness");
const { makeWorkspace, Things } = await import("@earendil-works/pi-roam/v1/server");
const { AgentConversation, ROOT_MAIN, SessionWorkspace } = await import("@earendil-works/pi-roam/v1/sessions");
const { owner, person, testServer } = await import("@earendil-works/pi-roam/v1/testing");
const { Outgoing, PATH } = await import("../route.ts");

type Server = Awaited<ReturnType<typeof testServer>>;
type Person = Awaited<ReturnType<typeof owner>>;
const [ONE, TWO] = ["01a2abe1-f809-4088-897c-76cbb2b6a6f1", "01a2abe1-f809-4088-897c-76cbb2b6a6f2"] as const;

it("goes on after a restart, and sends nothing where its person may not write", { timeout: 60_000 }, async () => {
	await says();
	const root = new URL("../", import.meta.url).pathname;
	let server: Server = await testServer({ plugins: [root], leaveOut: ["onboarding"] }, context);
	try {
		const me = await owner(server, context);
		const guest = await person(server, { name: "Bob" }, context);
		const session = await server.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "person", person: me.person } as const;
			const at = { workspace: await things.pi({}, ctx), name: "One", input: {}, by };
			return sessionOf((await makeWorkspace(things, SessionWorkspace, at, ctx)).workspace);
		}, context);
		const ask = async (as: Person, method: string, path: string, body?: string) => {
			const headers = { Authorization: `Bearer ${server.token(as)}` };
			const url = `http://127.0.0.1:${server.port}${PATH}${path}`;
			return (await fetch(url, { method, headers, ...(body === undefined ? {} : { body }) })).status;
		};
		const send = async (as: Person, id: string) => {
			const order = { session, conversation: ROOT_MAIN, parts: ["Hello wordsHERE"], words: "wordsHERE" };
			const how = { whenBusy: "steer", to: "agent", pieces: 1, seconds: 2 };
			assert.equal(await ask(as, "PUT", `/${id}/0/0?place=x`, "sound"), 200);
			assert.equal(await ask(as, "POST", `/${id}/send`, JSON.stringify({ ...order, ...how })), 200);
		};
		const items = async (as: Person) =>
			(await server.client(as, context)).root(async (ctx) => (await ctx.get(Outgoing, {})).items.value, context);
		const told = () =>
			server.host.root(
				async (ctx) => {
					const held = await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN });
					const entries = (await held.entries!({ limit: 100 }, ctx)).items as Parameters<typeof inputAuthor>[0][];
					return entries.filter((entry) => inputAuthor(entry) !== undefined).map((entry) => JSON.stringify(entry));
				},
				context,
				{ principal: me },
			);
		const until = async (is: () => Promise<boolean>) => {
			while (!(await is())) await new Promise((done) => setTimeout(done, 50));
		};

		assert.equal(started(), false);
		assert.equal(await ask(me, "GET", "/ready"), 200);
		// The press alone loads the model, before any sound is here.
		await until(async () => started());
		assert.equal(await ask(me, "POST", `/${ONE}/send`, "{}"), 400);
		await send(me, ONE);
		await send(guest, TWO);
		assert.deepEqual(await items(me), [{ id: ONE, place: `${session}/1`, seconds: 2 }]);
		server = await server.restart(context);
		await says("there.");
		await until(async () => (await told()).length === 1);
		const [message = ""] = await told();
		assert.match(message, /Hello there\./);
		assert.ok(message.includes(me.person));
		await until(async () => (await items(me)).length === 0);
		await until(async () => (await items(guest))[0]?.why !== undefined);
		assert.equal((await items(guest))[0]?.why, "closed");
		// A page that never heard the answer asks again: it stays the one message.
		await send(me, ONE);
		await new Promise((done) => setTimeout(done, 300));
		assert.equal((await told()).length, 1);
	} finally {
		await server.close(context);
	}
});
