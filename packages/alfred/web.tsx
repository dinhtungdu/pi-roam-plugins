// Alfred on the page.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, command, pageHold, requestForm, SmartToyIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { Alfred, AskAlfred, HisFace } from "./alfred.tsx";
import { AlfredKind, MayI } from "./contract.ts";
import { messages } from "./messages.ts";
import { ownFace } from "./own-face.ts";
import { alfredPlugin } from "./plugin.ts";
import { Room } from "./room.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	thingPage(self, AlfredKind, {
		title: messages.message("alfred"),
		icon: SmartToyIcon,
		views: [],
		configuration: true,
	});
	collect(self, Components, [ownFace("tung.alfred", HisFace)]);
	self.contribute(CodingRailSections, [{ slot: "body", part: alfredPlugin.id("room"), order: 5, component: Room }]);
	command(self, AskAlfred);
	pageHold(self, Alfred);
	requestForm(self, MayI);
});
