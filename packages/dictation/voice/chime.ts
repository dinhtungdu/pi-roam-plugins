// Two short tones that say voice mode went on (rising) or off (falling), so nobody has to look. Its own audio context,
// let out by a press: on an iPhone one that began outside a press waits for the next finger to be lifted.
let context: AudioContext | undefined;
let waiting = false;

/** Rising: on. Falling: off. In hertz. */
const NOTES = { on: [660, 990], off: [990, 590] } as const;
const NOTE_S = 0.09;
const GAP_S = 0.03;
/** Its length: the microphone ignores this much from its start, with room for its echo. */
export const CHIME_MS = 2 * (NOTE_S + GAP_S) * 1000 + 150;

/** `played` is told as it sounds, which may be later. */
export function chime(kind: "on" | "off", played?: () => void): void {
	try {
		context ??= new AudioContext();
	} catch {
		return;
	}
	const now = context;
	if (now.state === "running") {
		play(now, kind, played);
		return;
	}
	const asked = Date.now();
	// One let out much later would say something old.
	void now.resume().then(() => Date.now() - asked < STALE_MS && play(now, kind, played));
	// Not let out yet: the next lift of a finger does, as an iPhone wants.
	if (waiting) return;
	waiting = true;
	const press = () => {
		void now.resume();
		waiting = false;
		for (const kind of PRESSES) removeEventListener(kind, press, { capture: true });
	};
	for (const kind of PRESSES) addEventListener(kind, press, { capture: true });
}

const STALE_MS = 5000;
const PRESSES = ["pointerup", "touchend", "keydown"] as const;

function play(context: AudioContext, kind: "on" | "off", played: (() => void) | undefined): void {
	played?.();
	const start = context.currentTime + 0.01;
	for (const [n, pitch] of NOTES[kind].entries()) {
		const at = start + n * (NOTE_S + GAP_S);
		const tone = context.createOscillator();
		const loud = context.createGain();
		tone.type = "sine";
		tone.frequency.value = pitch;
		loud.gain.setValueAtTime(0, at);
		loud.gain.linearRampToValueAtTime(0.18, at + 0.01);
		loud.gain.exponentialRampToValueAtTime(0.001, at + NOTE_S);
		tone.connect(loud).connect(context.destination);
		tone.start(at);
		tone.stop(at + NOTE_S + 0.02);
	}
}
