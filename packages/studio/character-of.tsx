// The character of an app or of what is no app: the one its plugin gives (`dock-character.ts`), else ours (`dock-cast.ts`).
import { Components, useRegistry } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";
import { CAST } from "./dock-cast.ts";
import { DOCK_CHARACTERS, type DockCharacter } from "./dock-character.ts";

export function CharacterOf({
	id,
	children,
}: {
	readonly id: string;
	readonly children: (character: DockCharacter | undefined) => ReactNode;
}) {
	const Given = useRegistry(Components)?.get(`${DOCK_CHARACTERS}${id}`)?.value.component as
		| ComponentType<{ readonly children: (character: DockCharacter) => ReactNode }>
		| undefined;
	return Given === undefined ? children(CAST[id]) : <Given>{children}</Given>;
}
