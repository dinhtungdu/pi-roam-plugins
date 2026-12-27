// Who stands for this app in a phone's bar, where Studio has it.
import { CoordinatorApp } from "./contract.ts";
import { dockCharacter } from "./dock-character.ts";

/** A conductor with a baton. */
export const IN_DOCK = dockCharacter(CoordinatorApp, {
	dots: `
....tttttttt....
..tttttttttttt..
..tttttttttttt..
.ttttsssssstttt.
.tttsssssssstttw
.ttssssssssssttw
..tssessssesst.w
...ssssssssss.w.
....sssrrsss..w.
....vvwwwwvv.s..
...vvvvrrvvvvv..
..vvvvvwwvvv....
..svvvvwwvvv....
....vvvvvvvv....
....kk....kk....
....kk....kk....`,
});
