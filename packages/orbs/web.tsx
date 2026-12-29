// The orbs on the page: a part of every message box, how the machine shows, and the texts.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CloudIcon, Components, pageHold, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { OrbButton } from "./button.tsx";
import { OrbKind } from "./contract.ts";
import { OrbAway } from "./just-the-orb.tsx";
import { MenuWords } from "./menu-words.tsx";
import { messages } from "./messages.ts";
import { OnePress } from "./one-press.tsx";
import { orbsPlugin } from "./plugin.ts";
import { OrbSettings } from "./settings.tsx";
import { startAway } from "./start-away.ts";

export default defineFacet((_host, self) => {
	pageHold(self, OnePress);
	pageHold(self, MenuWords);
	composerPart(self, { slot: "footer", part: orbsPlugin.id("button"), component: OrbButton });
	thingPage(self, OrbKind, {
		title: messages.message("orb"),
		icon: CloudIcon,
		views: [],
		configuration: true,
		settings: { component: OrbSettings },
	});
	collect(self, Components, [startAway(orbsPlugin.name, OrbAway)]);
	self.contribute(Translations, messages.translations);
});
