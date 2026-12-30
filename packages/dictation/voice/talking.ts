// The one voice conversation of the page: where it was begun, its voice once the keeper runs it, and the message boxes of
// that place on the page now. It outlives every message box, so it goes on wherever the person goes, until it is ended.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useEffect, useSyncExternalStore } from "react";
import type { Voice } from "./use-voice.ts";

export type Talk = { readonly session: SessionId; readonly conversation: ConversationKey; readonly key: string };

let talk: Talk | undefined;
let voice: Voice | undefined;
/** How many message boxes of each place are on the page. */
const boxes = new Map<string, number>();
const watchers = new Set<() => void>();
const tell = () => {
	for (const watch of [...watchers]) watch();
};
const subscribe = (watch: () => void) => {
	watchers.add(watch);
	return () => void watchers.delete(watch);
};

export const keyOf = (session: SessionId | undefined, conversation: ConversationKey | undefined) =>
	`${session}/${conversation}`;

export function useTalk(): Talk | undefined {
	return useSyncExternalStore(subscribe, () => talk);
}

/** Its voice, where it is `key`'s. */
export function useTalkVoice(key: string): Voice | undefined {
	return useSyncExternalStore(subscribe, () => (talk?.key === key ? voice : undefined));
}

/** Whether a message box of `key` is on the page. */
export function useBoxShown(key: string | undefined): boolean {
	return useSyncExternalStore(subscribe, () => key !== undefined && (boxes.get(key) ?? 0) > 0);
}

export function useBox(key: string): void {
	useEffect(() => {
		boxes.set(key, (boxes.get(key) ?? 0) + 1);
		tell();
		return () => {
			boxes.set(key, (boxes.get(key) ?? 1) - 1);
			tell();
		};
	}, [key]);
}

export function startTalk(session: SessionId, conversation: ConversationKey): void {
	const key = keyOf(session, conversation);
	if (talk !== undefined) return;
	talk = { session, conversation, key };
	tell();
}

export function isTalk(key: string): boolean {
	return talk?.key === key;
}

/** Ends it, wherever it is. */
export function endTalk(): void {
	if (voice !== undefined) voice.end();
	else forgetTalk(talk?.key);
}

/** Over: its voice ended. */
export function forgetTalk(key: string | undefined): void {
	if (talk === undefined || talk.key !== key) return;
	talk = undefined;
	voice = undefined;
	tell();
}

export function showVoice(key: string, now: Voice | undefined): void {
	if (talk?.key !== key || voice === now) return;
	voice = now;
	tell();
}
