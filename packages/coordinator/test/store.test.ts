// The store as version 0.1.0 left it, opened by the code of now: Coordinators and threads come along, and a thread
// counts as not seen yet. It also holds the tables of a version before 0.1.0, which nothing
// may trip over.

import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	createHost,
	defineFacet,
	epochOf,
	type Facet,
	type Host,
	method,
	nul,
	obj,
	openStore,
	type PiRoamPrincipal,
	Server,
	sqliteBackend,
	str,
} from "@earendil-works/pi-roam/v1";
import { callerKey, openNodeSqliteDatabase } from "@earendil-works/pi-roam/v1/server";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { CoordinatorKind } from "../contract.ts";
import { NO_PLAN } from "../plan.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { CoordinatorStore, CoordinatorsV1, serveStore, ThreadsV1, UNKNOWN } from "../store.ts";

const COORDINATOR = ids.thing("c1", CoordinatorKind);
const ROW = { coordinator: COORDINATOR, place: ids.workspace("p1"), goal: "Good tea", making: false, limit: 3 };
const THREAD = {
	coordinator: COORDINATOR,
	session: ids.session("t1"),
	line: "The note is written",
	resolved: true,
	started: true,
	givenAt: epochOf(0),
	asking: false,
	said: "- Ann wrote: In blue",
};

/** The store of 0.1.0 under its own name, so its tables are the ones the code of now opens. */
const OldStore = coordinatorPlugin.local("store", {
	version: 1,
	params: {},
	members: { fill: method(obj({}), nul()) },
});

/** A table of before 0.1.0, in the shape some stores still hold. */
const Unpublished = coordinatorPlugin.table("coordinators", {
	version: 1,
	columns: { coordinator: str(), memory: str() },
	key: ["coordinator"],
	indexes: {},
});

const oldFacet = defineFacet((host) => {
	host.serve(OldStore, (_params, self) => {
		const coordinators = self.table(CoordinatorsV1);
		const threads = self.table(ThreadsV1);
		const unpublished = self.table(Unpublished);
		return {
			fill: (_args, ctx) =>
				self.tx(async (tx) => {
					tx.put(coordinators, { ...ROW, session: "s1" });
					tx.put(threads, THREAD);
					tx.put(unpublished, { coordinator: "c0", memory: "m0" });
					return null;
				}, ctx),
		};
	});
});

/** A host on the store file at `path` with `facet` loaded, for `work`; closed after it. */
async function on(path: string, facet: Facet<PiRoamPrincipal>, work: (host: Host<PiRoamPrincipal>) => Promise<void>) {
	const store = await openStore(sqliteBackend(await openNodeSqliteDatabase(path)), context);
	const host = createHost<PiRoamPrincipal>({
		address: Server(),
		principal: { kind: "server" },
		principalKey: callerKey,
		store,
		onError: (error) => assert.fail(error.kind),
	});
	try {
		await host.load([{ name: "coordinator", facet }], context);
		await work(host);
	} finally {
		await host.close(context);
		await store.close(context);
	}
}

it("reads the Coordinators and threads of version 0.1.0", async () => {
	const folder = await mkdtemp(join(tmpdir(), "coordinator-store-"));
	try {
		const path = join(folder, "store.db");
		await on(path, oldFacet, async (host) => {
			await (await host.get(OldStore, {}, context)).fill({}, context);
		});
		await on(
			path,
			defineFacet((host) => serveStore(host)),
			async (host) => {
				const store = await host.get(CoordinatorStore, {}, context);
				const coordinators = await store.coordinators.all.page({}, 10, context);
				assert.deepEqual(coordinators.items, [{ ...ROW, session: "s1", refusedAt: 0 }]);
				const { session } = (await store.threads.here.page({ coordinator: COORDINATOR }, 10, context)).items[0]!;
				const threads = await store.whole.one.page({ coordinator: COORDINATOR, session }, 1, context);
				assert.deepEqual(threads.items, [
					{ ...THREAD, taken: UNKNOWN, touchedAt: 0, here: true, plan: NO_PLAN, pictures: [], questions: [] },
				]);
			},
		);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});
