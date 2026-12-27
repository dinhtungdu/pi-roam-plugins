// The coordinated workspaces the reader sees anywhere in Pi, what their threads are at, and whether the reader may make
// one: what the app at home and Studio's Home list, and what decides its tile. From the reader's own places (`RolePlaces`), which a person who has only one shared
// workspace may hold too: a Selection over Pi takes only people who are in Pi itself.

import {
	mayMake,
	PI_WORKSPACE,
	type RolePlaceRow,
	RolePlaces,
	type SessionId,
	sessionOf,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld, useHeldEach, useWatch, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { CoordinatedWorkspace } from "./contract.ts";

const LIST = ["list"] as const;

const INFO = ["info"] as const;

const EVERYWHERE = {
	under: PI_WORKSPACE,
	kind: CoordinatedWorkspace.name,
	containers: false,
	makes: "",
	activity: true,
} as const;

/** How the reader's coordinated workspaces stand: loading, failed with its words, or there. */
export type Coordinators =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "ready"; readonly rows: readonly RolePlaceRow[] };

/** The coordinated workspaces the reader sees, wherever they are. */
export function useCoordinators(): Coordinators {
	const hold = useHeld(RolePlaces, EVERYWHERE, LIST);
	return useMemo(() => {
		switch (hold.kind) {
			case "loading":
			case "failed":
				return hold;
			// Nowhere in this Pi: nothing to list.
			case "unavailable":
				return { kind: "ready", rows: [] };
			case "ready":
				return { kind: "ready", rows: hold.held.data.list.rows };
		}
	}, [hold]);
}

/** How many of them, the last active ones, are asked what works there: work moves one up, so further down none does. */
const ASKED = 20;

const SESSIONS = ["children", "activity"] as const;

/** A thread that works now. */
export type Working = { readonly session: SessionId; readonly name: string };

/** The threads of `rows` that work now, by workspace; none where nothing works. */
export function useWorking(rows: readonly RolePlaceRow[]): {
	readonly working: ReadonlyMap<WorkspaceId, readonly Working[]>;
	readonly loading: boolean;
} {
	const asked = useMemo(
		() =>
			[...rows]
				.sort(lastActive)
				.slice(0, ASKED)
				.map(({ workspace }) => ({ workspace })),
		[rows],
	);
	const holds = useHeldEach(Workspace, asked, SESSIONS);
	return useMemo(() => {
		const working = new Map<WorkspaceId, readonly Working[]>();
		for (const [at, hold] of holds.entries()) {
			const place = asked[at];
			if (hold.kind !== "ready" || place === undefined) continue;
			const { children, activity } = hold.held.data;
			// The coordinator's own session, which its summary names, is no thread.
			const own = activity.summary?.session;
			const threads = children.rows.flatMap((row) =>
				row.kind === SessionWorkspace.name &&
				row.presence.kind === "present" &&
				row.presence.attention === "working" &&
				sessionOf(row.workspace) !== own
					? [{ session: sessionOf(row.workspace), name: row.name }]
					: [],
			);
			if (threads.length > 0) working.set(place.workspace, threads);
		}
		return { working, loading: holds.some(({ kind }) => kind === "loading") };
	}, [holds, asked]);
}

/** What `threads` are called, in one line. */
export const namesOf = (threads: readonly Working[]) => threads.map(({ name }) => name).join(", ");

/** The last active first. */
export function lastActive(a: RolePlaceRow, b: RolePlaceRow): number {
	return (b.activity?.touchedAt ?? 0) - (a.activity?.touchedAt ?? 0);
}

/**
 * Pi's own id where the reader may make a coordinated workspace right below it; `undefined` where they may not, and
 * until known. Its id, never `PI_WORKSPACE`: a make form asks for the machines there by it.
 */
export function usePiToMakeIn(): WorkspaceId | undefined {
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const makes = useWatch(pi.kind === "ready" ? pi.held.can.present?.makes : undefined);
	if (pi.kind !== "ready" || makes === undefined || !mayMake(makes, CoordinatedWorkspace)) return undefined;
	return pi.held.data.info.workspace;
}
