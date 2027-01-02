// What can be done with an assistant's session: his memory, what he may do, and his settings. He isn't finished with, renamed, moved or handed on,
// so Pi's acts for that aren't in his menu (`own-acts.ts`).
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { MenuBookIcon, navigate, useThings } from "@earendil-works/pi-roam/v1/web";
import type { RailAction } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect } from "react";
import { type Character, memoryOf } from "./character.ts";
import { messages } from "./messages.ts";
import { useCast, useMine } from "./mine.ts";
import type { ActsSource } from "./own-acts.ts";
import { Permissions, theirs } from "./permissions.tsx";
import { assistantsPlugin } from "./plugin.ts";

/** The address of the page `him` keeps on the person, once it is known. */
export function useMemoryPage(him: Character, session: string): string | undefined {
	const listed = useThings(session as unknown as WorkspaceId, { kind: InstructionsKind });
	const his =
		listed.kind === "ready"
			? listed.rows.find(({ from, name }) => from === null && name === memoryOf(him))
			: undefined;
	return his === undefined ? undefined : `/at/w/${session}/t/${his.thing}/settings`;
}

/** By session: a menu's item is asked outside of any component. */
const pages = new Map<string, string>();

export const Memory: RailAction = {
	id: assistantsPlugin.id("memory"),
	title: messages.message("memory"),
	order: 70,
	icon: MenuBookIcon,
	appliesTo: (row) => row.kind === "workspace" && pages.has(row.workspace),
	run: async (row) => {
		const page = row.kind === "workspace" ? pages.get(row.workspace) : undefined;
		if (page !== undefined) navigate(page);
	},
};

const ACTS = [Memory.id, Permissions.id, "pi.coding.settings"];

/** By character: opens his popup where his face stands (`assistants.tsx`), so a press on his row (Home's) calls him. */
export const callers = new Map<string, () => void>();
/** By character, out of the bar: the face last pressed to call him in an app's screen, which his popup comes out of. */
export const anchors = new Map<string, HTMLElement>();

export const ItsActs: ActsSource = ({ onSessions }) => {
	const houses = useMine()?.data.houses;
	const cast = useCast();
	for (const { session } of houses ?? []) theirs.add(session);
	useEffect(
		() =>
			onSessions(
				(houses ?? []).map(({ session, character }) => ({
					session,
					acts: ACTS,
					open: () => callers.get(character)?.(),
				})),
			),
		[houses, onSessions],
	);
	return cast.map((him) => {
		const session = houses?.find(({ character }) => character === him.id)?.session;
		return session === undefined ? null : <KnowsPage him={him} key={him.id} session={session} />;
	});
};

function KnowsPage({ him, session }: { readonly him: Character; readonly session: string }) {
	const page = useMemoryPage(him, session);
	useEffect(() => {
		if (page !== undefined) pages.set(session, page);
	}, [page, session]);
	return null;
}
