// One microphone at a time in a page: what takes it has the others let go.
const others = new Set<() => void>();

/** `letGo` is called when something else takes the microphone, until the answer is. */
export function lendMicrophone(letGo: () => void): () => void {
	others.add(letGo);
	return () => void others.delete(letGo);
}

export function takeMicrophone(): void {
	for (const letGo of [...others]) letGo();
}
