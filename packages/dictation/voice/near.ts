// Whether what was heard is the person's own voice or one further away: a television, somebody else in the room. What cuts
// speech out of sound takes both, and no noise filter tells them apart, but a voice at the microphone is much louder.
// Measured against how loud the person has been so far, so a quiet one is heard as well.

/** So much quieter than usual, 14 dB, is not somebody who leans back or lowers their voice. */
const FAR = 0.2;
/** So many utterances say how loud is usual. */
const KEPT = 8;

/** The loud parts count, not the breaths between words. */
const loudness = (levels: readonly number[]) => levels.toSorted((a, b) => a - b)[Math.floor(levels.length * 0.9)] ?? 0;

export class Near {
	/** How loud each of the last ones was that became a message. */
	#usual: number[] = [];
	#now: number[] | undefined;
	/** Those that ended and aren't written down yet, in order. */
	#ended: number[] = [];

	/** Somebody begins to speak. */
	begin(): void {
		this.#now = [];
	}

	/** A moment of sound, by its loudness. */
	hear(level: number): void {
		this.#now?.push(level);
	}

	/** Whether the voice being heard is far. */
	get far(): boolean {
		return this.#now !== undefined && this.#isFar(loudness(this.#now));
	}

	end(): void {
		this.#ended.push(loudness(this.#now ?? []));
		this.#now = undefined;
	}

	/** The latest that ended is never written down (the room was reset, or its decode failed). */
	unheard(): void {
		this.#ended.pop();
	}

	/** The oldest that ended is written down: whether it was far. If not, `words` in it say how loud the person is. */
	written(words: boolean): boolean {
		const level = this.#ended.shift();
		if (level === undefined) return false;
		const far = this.#isFar(level);
		if (!far && words && level > 0) this.#usual = [...this.#usual, level].slice(-KEPT);
		return far;
	}

	/** What is under way is lost; how loud the person is stays. */
	forget(): void {
		this.#now = undefined;
		this.#ended = [];
	}

	#isFar(level: number): boolean {
		if (this.#usual.length === 0) return false;
		const usual = this.#usual.toSorted((a, b) => a - b)[Math.floor(this.#usual.length / 2)] as number;
		return level < usual * FAR;
	}
}
