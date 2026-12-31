// The public link in a thing's Share: a switch, and once it is on the link to copy or to look at.
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	ErrorLine,
	LinkIcon,
	OpenInNewIcon,
	RowList,
	SwitchRow,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { SharePartProps } from "@earendil-works/pi-roam/v1/web/things";
import { useState } from "react";
import { PublicLink } from "./contract.ts";
import { messages } from "./messages.ts";

export const PublicLinkPart = ({ workspace, thing }: SharePartProps) =>
	thing === undefined ? null : <OfThing thing={thing} workspace={workspace} />;

const READ = ["can", "url"] as const;

function OfThing({ workspace, thing }: { readonly workspace: WorkspaceId; readonly thing: ThingId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(PublicLink, { workspace, thing }, READ);
	const [copied, setCopied] = useState(false);
	const ref = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction(ref);
	if (hold.kind !== "ready") return null;
	const { can, url } = hold.held.data;
	if (!can) return null;
	// Without a public name of the Pi's the address is only a path: this page's own then.
	const link = url === null ? undefined : new URL(url, location.origin).href;
	return (
		<RowList data={{ "data-links": "" }}>
			<SwitchRow
				checked={link !== undefined}
				data={{ "data-links-switch": "" }}
				description={t(link === undefined ? "off" : "on")}
				disabled={action.pending}
				label={t("public")}
				onChange={(on) => {
					setCopied(false);
					void action.run((ctx) => hold.held.plain.set({ on }, ctx));
				}}
			/>
			{link === undefined ? null : (
				<>
					<ActionRow
						data={{ "data-links-copy": link }}
						Icon={LinkIcon}
						label={t(copied ? "copied" : "copy")}
						onChoose={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}
						plain
					/>
					<ActionRow
						data={{ "data-links-open": "" }}
						Icon={OpenInNewIcon}
						label={t("open")}
						onChoose={() => void window.open(link, "_blank", "noopener")}
						plain
					/>
				</>
			)}
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</RowList>
	);
}
