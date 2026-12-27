// A reminder that comes due reaches the phone: a plugin wakes Alfred, and his answer is told as one the person waits for. In
// any other session it isn't, and "✓" never is.
import assert from "node:assert/strict";
import { after, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until as holds, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { piOf, until } from "../../notify/test/pi.ts";
import { receiver } from "../../notify/test/receiver.ts";
import { MyAssistants } from "../contract.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const service = await receiver();
process.env.TUNG_NOTIFY_PUSH = service.origin;
after(() => service.close());

it("tells the phone what he says by himself", async (test) => {
	const server = await testServer({ plugins: [at("../"), at("../../notify/"), TEST_MODEL_PROVIDER] }, context);
	test.after(() => server.close(context));
	const owner = await machineOwner(server, context);
	const pi = piOf(server, owner, service);
	const root = await pi.asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
	const provider = await testModelProvider(
		server,
		{ workspace: root, by: owner, script: ["✓", "Time to call the dentist."] },
		context,
	);
	const defaults = await holds(
		(await server.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
		(id) => id !== "",
		context,
	);
	await pi.as(owner, async (ctx) => {
		const thing = ids.thing(defaults, SessionDefaultsKind);
		const ref = await ctx.get(SessionDefaultsKind.contract, { workspace: root, thing });
		await withTicks(ref, "edit")!.setFields(
			{ model: { provider, model: ids.model("faux-1"), thinking: "off" } },
			ctx,
		);
	});
	const session = (
		await pi.as(owner, async (ctx) => (await ctx.get(MyAssistants, {})).call({ character: "alfred" }, ctx))
	).session as unknown as WorkspaceId;
	const phone = await pi.phone("one");
	await pi.tell(session, "some.clock");
	await new Promise((resolve) => setTimeout(resolve, 9_000));
	assert.deepEqual(
		pi.cameOn(phone).filter(({ note }) => note),
		[],
		"nothing to say, nothing told",
	);
	await pi.tell(session, "some.clock");
	await until("the reminder is told", () =>
		pi.cameOn(phone).some(({ note }) => note?.body === "Time to call the dentist."),
	);
});
