// The assistants there are, the first the one a key calls. Another one is another file like `alfred.ts`, and a line here.
import { ALFRED } from "./alfred.ts";
import type { Character } from "./character.ts";

export const CAST: readonly [Character, ...Character[]] = [ALFRED];

export const characterOf = (id: string): Character | undefined => CAST.find((one) => one.id === id);
