// Alfred, the first of the cast: Assistants contributes him to its own `Cast`, as other plugins contribute theirs.
import { ALFRED } from "./alfred.ts";
import type { Character } from "./character.ts";

export const OWN: readonly Character[] = [ALFRED];

/** The cast in the order it stands: Alfred first, the one Cmd+I calls where he stands. */
export const inOrder = (cast: readonly Character[]): Character[] =>
	cast.filter((one, at) => cast.findIndex((other) => other.id === one.id) === at);
