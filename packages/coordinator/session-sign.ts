// A copy of `sessionSign` in packages/studio/session-sign.ts, as a plugin's build takes nothing from a folder beside it.
// `test/contracts.test.ts` holds the two to each other. Here it is read: what plugins say of a session stands under its thread.
import type { ComponentType, ReactNode } from "react";

/** What is said of a session: a sign, and in a few words what it means. */
export type Sign = { readonly Icon: ComponentType; readonly says: string };
export type SessionSignProps = {
	/** The session's workspace. */
	readonly session: string;
	/** Draws it; `undefined` where there is nothing to say of this one. */
	readonly children: (sign: Sign | undefined) => ReactNode;
};

/** What the names of all of them begin with, among the components plugins offer each other. */
export const SESSION_SIGNS = "tung.studio.session-sign.";
