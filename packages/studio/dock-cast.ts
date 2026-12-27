// Who hangs in a phone's bar for what is Pi's own, in the hand of our assistants: small dots, and their colours. Other apps bring
// theirs (`dock-character.ts`).
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { DockCharacter } from "./dock-character.ts";
import { StudioHome } from "./plugin.ts";

/** Pi's mark, on a cord. */
const HOME: DockCharacter = {
	dots: `
................
................
................
..ooooooooo.....
..ooooooooo.....
..ooooooooo.....
..iii...ooo.....
..iii...ooo.....
..iii...ooo.....
..iiiiii...ggg..
..iiiiii...ggg..
..iiiiii...ggg..
..iii......ggg..
..iii......ggg..
..iii......ggg..
................`,
	eyes: [
		[3, 9],
		[3, 10],
		[12, 9],
		[12, 10],
	],
	cord: 3,
	comes: "swinging",
};

/** A robot with code in its eyes, on a cable. */
const CODING: DockCharacter = {
	dots: `
......kkkk......
.......kk.......
...bbbbbbbbbb...
..bbbbbbbbbbbb..
.bbnnnnnnnnnnbb.
.bnnnnnnnnnnnnb.
.bnnnnnnnnnnnnb.
.bnnnnnnnnnnnnb.
.bnnnnnnnnnnnnb.
.bnnnnnnnnnnnnb.
.bnnnnnnnnnnnnb.
.bnnnnnwwnnnnnb.
.bbnnnnnnnnnnbb.
..bbbbbbbbbbbb..
....kk....kk....
....kk....kk....`,
	eyes: [
		[5, 8],
		[4, 9],
		[5, 10],
		[10, 8],
		[11, 9],
		[10, 10],
	],
	eyesIn: "w",
	cord: 0,
	comes: "lowered",
};

/** A letter under a parachute. */
const INBOX: DockCharacter = {
	dots: `
....rrwwwwrr....
..rrrwwwwwwrrr..
.rrrrwwwwwwrrrr.
.rr..ww..ww..rr.
.h............h.
..h..........h..
...h........h...
..rrrrrrrrrrrr..
..rwwwwwwwwwwr..
..rrwwwwwwwwrr..
..rwrwwwwwwrwr..
..rwwrwwwwrwwr..
..rwwwrrrrwwwr..
..rwwwwwwwwwwr..
..rrrrrrrrrrrr..
................`,
	eyes: [
		[6, 9],
		[6, 10],
		[9, 9],
		[9, 10],
	],
	comes: "floating",
};

/** By the app's id, or that of what is no app (`globals.ts`). */
export const CAST: Readonly<Record<string, DockCharacter>> = { [StudioHome]: HOME, [CodingApp]: CODING, inbox: INBOX };
