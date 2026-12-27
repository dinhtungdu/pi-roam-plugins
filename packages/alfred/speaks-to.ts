// A copy of `SpeaksTo` in packages/notify/speaks-to.ts, as a plugin's build takes nothing from a folder beside it. With
// that plugin off nothing reads it.
import { type PersonId, plugin, type SessionId } from "@earendil-works/pi-roam/v1";

export type SpeaksTo = readonly { readonly session: SessionId; readonly person: PersonId }[];
export const SpeaksTo = plugin("tung.notify").registry<SpeaksTo, SpeaksTo>("speaks-to", { version: 1 });
