// The orbs on the page: a part of every message box, how the machine shows, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CloudIcon, pageHold, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { OrbButton } from "./button.tsx";
import { OrbKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { OnePress } from "./one-press.tsx";
import { orbsPlugin } from "./plugin.ts";
import { OrbSettings } from "./settings.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, OnePress);
	composerPart(self, { slot: "footer", part: orbsPlugin.id("button"), component: OrbButton });
	thingPage(self, OrbKind, {
		title: messages.message("orb"),
		icon: CloudIcon,
		views: [],
		configuration: true,
		settings: { component: OrbSettings },
	});
	self.contribute(Translations, messages.translations);
});
