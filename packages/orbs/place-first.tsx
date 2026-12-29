// On the start screen, a machine picked in Pi's location menu is the whole choice, as Amp Orb's is (`one-press.tsx`): in a
// project its folder there is taken, outside one a new scratch folder. A project whose default is an orb has no folder Pi
// could offer on this Mac, so Pi would only list the home and recent folders. The project's folder is typed into the
// menu and its "Use …" row pressed, by the names Pi puts on the rows. Where that finds nothing, the person sees the page.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { messages as sessions } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { useEffect, useEffectEvent, useState } from "react";
import { MACHINE, StartFolder } from "./contract.ts";

const MENU = "[data-command-menu]";
/** How long the next page may take to come. */
const PATIENCE_MS = 3000;
const NONE = [] as const;
const rowOf = (name: string) => document.querySelector<HTMLElement>(`${MENU} [data-command-row=${CSS.escape(name)}]`);

/** Waits a frame at a time for `found` to answer something, for `PATIENCE_MS` at most. */
const waitFor = <T,>(found: () => T | null): Promise<T | null> =>
	new Promise((done) => {
		const until = Date.now() + PATIENCE_MS;
		const look = () => {
			if (document.querySelector(MENU) === null || Date.now() > until) return done(null);
			const it = found();
			if (it !== null) done(it);
			else requestAnimationFrame(look);
		};
		requestAnimationFrame(look);
	});

/** Types `text` into the menu's field as a person would, so its own state follows. */
function type(text: string): boolean {
	const field = document.querySelector<HTMLInputElement>(`${MENU} input`);
	const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
	if (field === null || set === undefined) return false;
	set.call(field, text);
	field.dispatchEvent(new Event("input", { bubbles: true }));
	return true;
}

/** What `StartFolder` says of the place; `undefined` until it answered. */
export type Found = {
	readonly project: boolean;
	readonly orb: boolean;
	readonly at: { readonly machine: string; readonly folder: string } | null;
};

/** `StartFolder`'s answer for `workspace`, once it came. */
export function useStartFolder(workspace: WorkspaceId): Found | undefined {
	const hold = useHeld(StartFolder, { workspace }, NONE);
	const start = hold.kind === "ready" ? hold.held.plain : undefined;
	const finding = useAction(start);
	const [found, setFound] = useState<Found>();
	const find = useEffectEvent(async () => {
		const done = await finding.overlap((ctx) => start!.find({}, ctx));
		if (done.kind === "done") setFound(done.value);
	});
	const ready = start !== undefined;
	useEffect(() => {
		if (ready) void find();
	}, [ready]);
	return found;
}

export function PlaceFirst({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(sessions);
	const scratch = t("scratchFolder");
	const found = useStartFolder(workspace);
	const machines = useMachines(workspace);
	const rows = machines.kind === "ready" ? machines.rows : undefined;

	const onMachine = useEffectEvent(async (name: string) => {
		const machine = rows?.find((row) => row.name === name);
		if (machine === undefined || found === undefined) return;
		// The machine's own page is there once its row went and the scratch folder's came.
		const page = await waitFor(() => (rowOf(name) === null ? rowOf(scratch) : null));
		if (page === null) return;
		const { project, at } = found;
		if (!project) return page.click();
		if (at === null || at.machine !== machine.machine) return;
		if (!type(at.folder)) return;
		(await waitFor(() => rowOf(t("usePath", at.folder))))?.click();
	});

	useEffect(() => {
		const pressed = (event: MouseEvent) => {
			const row = event.target instanceof Element ? event.target.closest(`${MENU} [data-command-continue]`) : null;
			const name = row?.getAttribute("data-command-row");
			// Amp Orb's own press is `one-press.tsx`'s.
			if (name === null || name === undefined || name === MACHINE) return;
			void onMachine(name);
		};
		document.addEventListener("click", pressed, true);
		return () => document.removeEventListener("click", pressed, true);
	}, []);
	return null;
}
