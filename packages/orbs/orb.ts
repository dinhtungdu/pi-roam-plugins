// What makes an orb ready for Pi, once its portal answers: the bridge this Pi has, and pi-env's daemon for Linux.

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { BRIDGE, BRIDGE_VERSION } from "./bridge.ts";
import { askPortal, type Portal, PortalError } from "./link.ts";

/** What the bridge says of its orb: `now` and `uptime` by the orb's own clocks. */
export type OrbState = {
	readonly pid: number;
	readonly uptime: number;
	readonly now: number;
	readonly channels: number;
	readonly daemon: boolean;
	readonly home: string;
	readonly platform: string;
	readonly arch: string;
};

const PART = 2_000_000;

/**
 * Sends what the orb behind `portal` lacks, and answers the daemon's name there (its hash) and its state. `daemonFor`:
 * pi-env's program for a system. It asks the orb, so it wakes a paused one.
 */
export async function readyOrb(
	portal: Portal,
	daemonFor: (system: { readonly platform: string; readonly arch: string }) => string | undefined,
	signal?: AbortSignal,
): Promise<{ readonly sha: string; readonly state: OrbState }> {
	const more = signal === undefined ? {} : { signal };
	const ask = async (path: string, how = {}) => await askPortal(portal, path, { ...more, ...how });
	let first = await ask("/state");
	if (first.headers.get("x-pi-orb") !== String(BRIDGE_VERSION)) {
		await first.body?.cancel();
		const loaded = await ask("/load", { method: "PUT", body: BRIDGE });
		await loaded.body?.cancel();
		first = await ask("/state");
	}
	const system = (await first.json()) as OrbState;
	const file = daemonFor(system);
	if (file === undefined) throw new PortalError(`Pi has no program for ${system.platform} ${system.arch}`);
	const daemon = await readFile(file);
	const sha = createHash("sha256").update(daemon).digest("hex");
	const state = (await (await ask(`/state?sha=${sha}`)).json()) as OrbState;
	for (let from = 0; !state.daemon && from < daemon.length; from += PART) {
		const sent = await askPortal(portal, `/daemon?sha=${sha}&from=${from}&size=${daemon.length}`, {
			...more,
			method: "PUT",
			body: daemon.subarray(from, from + PART),
		});
		if (!sent.ok) throw new PortalError(`The orb didn't take Pi's program: ${await sent.text()}`);
		await sent.body?.cancel();
	}
	return { sha, state };
}
