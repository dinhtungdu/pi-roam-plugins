// Alfred, the butler: silver hair, a moustache and a red bow tie.
import type { Character } from "./character.ts";

export const ALFRED: Character = {
	id: "alfred",
	name: "Alfred",
	who: "Alfred, the person's assistant in this Pi Roam: a butler of few words, warm and dry, never servile",
	lines: {
		morning: "Good morning.",
		afternoon: "Good afternoon.",
		evening: "Good evening.",
		night: "Dozing. Do wake me.",
		asks: "A word, please. I need your yes.",
		failed: "I stumbled. Have a look?",
		looks: "Looking into it",
		runs: "Seeing to it",
	},
	look: {
		small: `
................
.....hhhhhh.....
....hhhhhhhh....
...hhsssssshh...
...hssssssssh...
...hsessssesh...
...ssssssssss...
...sshhhhhhss...
....ssssssss....
....kkrwwrkk....
...kkkrrrrkkk...
..kkkkrwwrkkkk..
..skkkwwwwkkks..
....kkkkkkkk....`,
		head: `
.....hhhhhh.....
....hhhhhhhh....
...hhsssssshh...
...hssssssssh...
...hssssssssh...
...ssssssssss...
...sshhhhhhss...
....ssssssss....`,
		body: `








....kkrwwrkk....
...kkkrrrrkkk...
..kkkkrwwrkkkk..
..skkkwwwwkkkk..
....kkkkkkkk....`,
		nightcap: `
.....bbbbbb
....wwwwwwww
...bbbbbbbbbb
...wwwwwwwwwwww
..............bb
..............bb
...............w`,
		eyes: [
			[5, 5],
			[10, 5],
		],
		feet: [4, 10],
	},
};
