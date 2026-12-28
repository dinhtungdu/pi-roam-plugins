// What `tung.replies` takes of other plugins' pages, as it declares it: a copy of `PillAction` and `offered`
// in packages/replies/contract.web.ts, since a plugin's build takes nothing from a folder beside it. `test/replies.test.ts` holds the
// two to each other.
import type { Context, MessageData, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { componentOf } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";

type Where = {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly of?: string | undefined;
};
type Run = (context: Context) => Promise<unknown>;
type Done = { readonly said: MessageData; readonly useUndo?: () => Run | undefined };
type Stuck = { readonly stuck: MessageData; readonly ask: MessageData };
type Press = { readonly title?: MessageData; readonly icon?: ComponentType } & (
	| { readonly run: (context: Context) => Promise<Done | Stuck | undefined> }
	| { readonly href: string }
);
export type PillAction = {
	readonly id: string;
	readonly title: MessageData;
	readonly icon: ComponentType;
	readonly use: (where: Where) => Press | "wait" | undefined;
	readonly archives?: true;
};

/**
 * `actions` as a web facet contributes them, to Pi's own `Components`: each a component by its action's id that hands
 * the action to whatever asks for it, so that nothing is missing where Replies isn't there.
 */
export const offered = (actions: readonly PillAction[]): readonly ReturnType<typeof componentOf>[] =>
	actions.map((action) => componentOf<Asks>({ name: action.id }, ({ children }) => children(action)));
export type Asks = { readonly children: (action: PillAction) => ReactNode };
