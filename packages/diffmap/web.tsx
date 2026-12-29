// The Diff map on the page: a pane beside the session's chat, and a sent note as the person's message.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LanIcon, plugin } from "@earendil-works/pi-roam/v1/web";
import {
	type EntryRendererProps,
	entryRenderer,
	SessionParts,
	sidePart,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { NoteEntry } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./pane.module.css";
import { MapPane } from "./pane.tsx";

const MapPaneToken = plugin("tung.diffmap").sidePart<undefined>("map");

function SentNote({
	entry,
}: EntryRendererProps<{ readonly note: string; readonly about: string; readonly text: string }>) {
	return (
		<div className={styles.sent} data-diffmap-sent={entry.data.note}>
			<span className={styles.sentWhere}>{entry.data.about}</span>
			<span>{entry.data.text}</span>
		</div>
	);
}

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: MapPaneToken,
			title: messages.message("title"),
			icon: LanIcon,
			component: ({ session }) => <MapPane session={session} />,
			keepMounted: true,
		}),
	]);
	entryRenderer(self, NoteEntry, SentNote);
	self.contribute(Translations, messages.translations);
});
