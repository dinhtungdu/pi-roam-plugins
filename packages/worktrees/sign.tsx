// Git's sign after a session's name in Studio's sidebar: its work is out, on the main branch or in a pull request.
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { Shipped } from "./contract.ts";
import { MergedSign, PullSign } from "./git-signs.tsx";
import { messages } from "./messages.ts";
import type { SessionSignProps } from "./session-sign.ts";

const INFO = ["info"] as const;
const SHIPPED = ["shipped"] as const;

export function ShippedSign({ session, children }: SessionSignProps) {
	const { t } = useMessages(messages);
	// One for the whole page, however many rows ask.
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const workspace = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const hold = useHeld(Shipped, workspace === undefined ? undefined : { workspace }, SHIPPED);
	const found = hold.kind === "ready" ? hold.held.data.shipped.find((one) => one.session === session) : undefined;
	if (found === undefined) return children(undefined);
	const { at, base, number } = found;
	const says =
		at === "merged" ? t("signMerged", number) : at === "sent" ? t("signSent", number) : t("signLanded", base);
	return children({ Icon: at === "sent" ? PullSign : MergedSign, says });
}
