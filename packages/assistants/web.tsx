// The assistants on the page.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, command, pageHold, requestForm, SmartToyIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions, CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { Ask, Assistants, OwnFaces } from "./assistants.tsx";
import { AssistantKind, MayI } from "./contract.ts";
import { ItsActs, Memory } from "./its-acts.tsx";
import { messages } from "./messages.ts";
import { ownActs } from "./own-acts.ts";
import { ownFace } from "./own-face.ts";
import { assistantsPlugin } from "./plugin.ts";
import { Rooms } from "./room.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	thingPage(self, AssistantKind, {
		title: messages.message("assistant"),
		icon: SmartToyIcon,
		views: [],
		configuration: true,
	});
	collect(self, Components, [ownFace("tung.assistants", OwnFaces), ownActs("tung.assistants", ItsActs)]);
	self.contribute(CodingRailSections, [
		{ slot: "body", part: assistantsPlugin.id("rooms"), order: 5, component: Rooms },
	]);
	self.contribute(CodingRailActions, [Memory]);
	command(self, Ask);
	pageHold(self, Assistants);
	requestForm(self, MayI);
});
