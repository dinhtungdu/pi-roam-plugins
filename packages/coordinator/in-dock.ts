// Who stands for this app in a phone's bar, where Studio has it.
import { CoordinatorApp } from "./contract.ts";
import { dockCharacter } from "./dock-character.ts";

/** A spider, who has all the threads. */
export const IN_DOCK = dockCharacter(CoordinatorApp, {
	dots: `
................
.v..v......v..v.
v..v........v..v
v..v..vvvv..v..v
v...vvvvvvvv...v
.v.vvvvvvvvvv.v.
..vvvvvvvvvvvv..
vvvvvvvvvvvvvvvv
...vvvvvvvvvv...
.vvvwwwvvwwwvvv.
v..vwwwvvwwwv..v
v..vvvvvvvvvv..v
v...vvvwwvvv...v
v....vvvvvv....v
.v............v.
................`,
	eyes: [
		[5, 9],
		[5, 10],
		[10, 9],
		[10, 10],
	],
	cord: 3,
	comes: "darting",
});
