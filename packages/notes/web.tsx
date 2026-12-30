import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { MenuBookIcon, pageHold, Recommended, thingPage } from "@earendil-works/pi-roam/v1/web";
import { modalRouteView } from "@earendil-works/pi-roam/v1/web/kit";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { NoteKind, NoteModalRoute, NoteView } from "./contract.ts";
import { messages } from "./messages.ts";
import { NoteLinks, NoteModal, notePiece } from "./note-modal.tsx";
import { NoteMake } from "./note-pick.tsx";
import { NOTE_READ, NoteScreen, NoteSettings } from "./note-view.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, NoteKind, {
		title: messages.message("kindTitle"),
		icon: MenuBookIcon,
		make: { component: NoteMake },
		views: [
			{
				id: NoteView,
				title: messages.message("kindTitle"),
				area: "main",
				component: NoteScreen,
				read: NOTE_READ,
				keepMounted: true,
			},
		],
		settings: { component: NoteSettings },
	});
	modalRouteView(self, { id: NoteModalRoute, component: NoteModal, route: notePiece });
	pageHold(self, NoteLinks);
	thingMention(self, NoteKind, { title: messages.message("kindTitle"), icon: MenuBookIcon });
	self.contribute(Recommended, [
		{ place: Project, kinds: [NoteKind] },
		{ place: SessionWorkspace, kinds: [NoteKind] },
	]);
	self.contribute(Translations, messages.translations);
});
