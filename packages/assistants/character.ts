// What makes one assistant another: a name, a manner, a look and lines of his own. All else (the window, the room, the memory, what
// is asked first) is the same for each. Plain data, so that the server, the agent and the page read one file.

/** Drawings in rows of letters: a letter is a colour (`face.module.css`), `.` is nothing; 16 wide, from the row under the top. */
export type Look = {
	/** All of him but his feet, at the size of an icon. */
	readonly small: string;
	/** At full size in parts, which move apart from each other: his head without eyes, all under it, and his night's cap over it. */
	readonly head: string;
	readonly body: string;
	readonly nightcap: string;
	/** Where his eyes are, a dot each, and the first of the two columns of each foot. */
	readonly eyes: readonly (readonly [x: number, y: number])[];
	readonly feet: readonly [left: number, right: number];
};

export type Character = {
	/** For good: what is kept of him is kept under it. */
	readonly id: string;
	/** His session's name, and so the one under everything he writes elsewhere. */
	readonly name: string;
	/** Who he is, told to his agent as "You are …". */
	readonly who: string;
	readonly lines: {
		readonly morning: string;
		readonly afternoon: string;
		readonly evening: string;
		readonly night: string;
		readonly asks: string;
		readonly failed: string;
		readonly looks: string;
		readonly runs: string;
	};
	readonly look: Look;
};

export const memoryOf = ({ name }: Character): string => `What ${name} remembers`;
