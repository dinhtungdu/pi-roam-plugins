// What the layer asks of the server, each call in the page's own scope.
import { BACKGROUND_CONTEXT, type Context, type Reference } from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { useHost } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import type { Anchor, ThingComments } from "./contract.ts";

type Comments = Pick<Reference<typeof ThingComments>, "start" | "say" | "done" | "file">;

export type Calls = {
	readonly start: (anchor: Anchor, parts: readonly SendPart[], context: Context) => Promise<string>;
	readonly say: (thread: string, parts: readonly SendPart[], context: Context) => Promise<unknown>;
	readonly done: (thread: string, done: boolean) => Promise<unknown>;
	readonly file: () => Promise<{ readonly name: string; readonly type: string; readonly text: string } | null>;
};

export function useCalls(comments: Comments | undefined): Calls | undefined {
	const host = useHost();
	return useMemo(
		() =>
			comments === undefined
				? undefined
				: {
						start: async (anchor, parts, context) =>
							(await host.root((ctx) => comments.start({ anchor, parts: [...parts] }, ctx), context)).thread,
						say: (thread, parts, context) =>
							host.root((ctx) => comments.say({ thread, parts: [...parts] }, ctx), context),
						done: (thread, done) => host.root((ctx) => comments.done({ thread, done }, ctx), BACKGROUND_CONTEXT),
						file: () => host.root((ctx) => comments.file({}, ctx), BACKGROUND_CONTEXT),
					},
		[host, comments],
	);
}
