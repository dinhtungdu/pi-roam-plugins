// A portal and its orb on this Mac, for tests: the real bridge behind a proxy that signs in, cuts and sleeps as Amp's do.
import { type ChildProcess, spawn } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOADER } from "../bridge.ts";
import type { Portal } from "../link.ts";

export async function fakeOrb(home = mkdtempSync(join(tmpdir(), "orb-"))) {
	writeFileSync(join(home, "loader.mjs"), LOADER);
	chmodSync(home, 0o700);
	const probe = http.createServer().listen(0, "127.0.0.1");
	await new Promise((done) => probe.once("listening", done));
	const inner = (probe.address() as AddressInfo).port;
	await new Promise((done) => probe.close(done));
	const orb: ChildProcess = spawn(process.execPath, [join(home, "loader.mjs")], {
		env: { ...process.env, HOME: home, PORT: String(inner) },
		stdio: "inherit",
	});
	const counts = { requests: 0, cuts: 0, signIns: 0, wakes: 0 };
	let cookie = "session=0";
	let held = cookie;
	let asleep = false;
	let dripping = false;
	const open = new Set<http.ServerResponse>();
	const cut = () => {
		for (const each of open) {
			each.destroy();
			counts.cuts++;
		}
	};
	const proxy = http.createServer((ask, answer) => {
		counts.requests++;
		if (ask.url === "/sign-in")
			return void answer.writeHead(302, { location: "/", "set-cookie": `${cookie}; Path=/` }).end();
		if (ask.headers.cookie !== cookie) return void answer.writeHead(302, { location: "https://ampcode.com" }).end();
		if (asleep) {
			asleep = false;
			counts.wakes++;
			orb.kill("SIGCONT");
			return void answer.writeHead(503, { "x-amp-portal-error": "waking" }).end();
		}
		open.add(answer);
		answer.on("close", () => open.delete(answer));
		const on = http.request(
			{
				port: inner,
				path: ask.url,
				method: ask.method,
				headers: { ...ask.headers, "x-amp-authenticated": "amp-user=yes,collaborator=yes" },
			},
			(back) => {
				answer.writeHead(back.statusCode ?? 502, back.headers);
				if (dripping)
					void (async () => {
						for await (const part of back as AsyncIterable<Buffer>)
							for (let at = 0; at < part.length; at += 5000) {
								answer.write(part.subarray(at, at + 5000));
								await new Promise((done) => setTimeout(done, 3));
							}
						answer.end();
					})().catch(() => answer.destroy());
				else back.pipe(answer);
				back.on("error", () => answer.destroy());
			},
		);
		on.on("error", () => (answer.headersSent ? answer.destroy() : answer.writeHead(502).end()));
		answer.on("close", () => on.destroy());
		ask.pipe(on);
	});
	proxy.listen(0, "127.0.0.1");
	await new Promise((done) => proxy.once("listening", done));
	const portal: Portal = {
		url: `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`,
		cookie: async (fresh) => {
			if (fresh) {
				counts.signIns++;
				held = cookie;
			}
			return held;
		},
	};
	return {
		portal,
		home,
		counts,
		cut,
		/** Every sign-in ends, as after 12 hours. */
		expire: () => {
			cookie = `session=${counts.signIns + 1}`;
		},
		/** Brings answers in small pieces; what is open is asked again. */
		drip: (on: boolean) => {
			dripping = on;
			cut();
		},
		sleep: () => {
			asleep = true;
			cut();
			orb.kill("SIGSTOP");
		},
		stop: () => {
			orb.kill("SIGCONT");
			orb.kill();
			proxy.close();
			proxy.closeAllConnections();
		},
	};
}
