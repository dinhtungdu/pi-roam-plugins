// A copy of `SessionFace` in packages/studio/session-face.ts, as a plugin's build takes nothing from a folder beside it: a
// session's creature. `test/contracts.test.ts` holds the two to each other. While Studio is off nobody answers to it.
import { plugin } from "@earendil-works/pi-roam/v1/web";

export const SessionFace = plugin("tung.studio").component<{
	readonly session: string;
	readonly mood: "asleep" | "working" | "wants" | "failed";
	readonly size?: number;
}>("session-face");
