import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { Connection, piEnvDaemons, RemoteExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { openLink } from "../link.ts";
import { readyOrb } from "../orb.ts";
import { fakeOrb } from "./portal.ts";

const daemon = (system: object) => piEnvDaemons().for(system as never);

describe("the link to an orb", () => {
	let orb: Awaited<ReturnType<typeof fakeOrb>>;
	let connection: Connection;
	let opened = 0;
	before(async () => {
		orb = await fakeOrb();
		const { sha } = await readyOrb(orb.portal, daemon);
		connection = new Connection({
			transport: (token, events, signal) => {
				opened++;
				// Pings as often as can be, so that one falls into every gap there is.
				return openLink(orb.portal, sha, token, events, signal, 2);
			},
		});
	});
	after(async () => {
		await connection.close();
		orb.stop();
	});
	const run = async (command: string) => {
		const out: Uint8Array[] = [];
		const { json } = await connection.request(
			"exec",
			{ cwd: orb.home, command },
			{ onEvent: (_json, bytes) => out.push(Buffer.from(bytes)) },
		);
		return { code: json.exitCode, out: Buffer.concat(out).toString() };
	};

	it("sends the bridge and the daemon once", async () => {
		const { state } = await readyOrb(orb.portal, daemon);
		assert.equal(state.daemon, true);
	});

	it("loses nothing when the portal cuts what is open", async () => {
		const cutter = setInterval(orb.cut, 150);
		const { code, out } = await run("for i in $(seq 1 20); do echo line $i; sleep 0.1; done");
		assert.equal(code, 0);
		assert.equal(out, Array.from({ length: 20 }, (_, i) => `line ${i + 1}\n`).join(""));
		const env = new RemoteExecutionEnv({ connection, id: "test", cwd: orb.home });
		const big = randomBytes(5_000_000);
		const written = await env.writeFile("big", big, BACKGROUND_CONTEXT);
		assert.equal(written.ok, true);
		const read = await env.readBinaryFile("big", BACKGROUND_CONTEXT);
		clearInterval(cutter);
		assert.equal(read.ok && Buffer.from(read.value).equals(big), true);
		assert.ok(orb.counts.cuts > 5, `${orb.counts.cuts} cuts`);
		assert.equal(opened, 1);
	});

	it("keeps its own pings out of what is half here", async () => {
		// A megabyte in small pieces with time between them, as a real portal brings it.
		orb.drip(true);
		const { out } = await run("head -c 1000000 /dev/zero | tr '\\0' x");
		orb.drip(false);
		assert.equal(out.length, 1_000_000);
		assert.equal(opened, 1);
	});

	it("signs in anew when the portal asks", async () => {
		orb.expire();
		orb.cut();
		assert.equal((await run("echo in")).out, "in\n");
		assert.ok(orb.counts.signIns > 0);
	});

	it("wakes a paused orb with the next command, on the same connection", async () => {
		await run("sleep 300 & echo $! > pid");
		orb.sleep();
		const { out } = await run("kill -0 $(cat pid) && echo still there");
		assert.equal(out, "still there\n");
		assert.equal(orb.counts.wakes, 1);
		assert.equal(opened, 1);
	});
});
