// The orbs on the page: a part of every message box, how the machine shows, and the texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CloudIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { OrbButton } from "./button.tsx";
import { OrbKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { orbsPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "footer", part: orbsPlugin.id("button"), component: OrbButton });
	thingPage(self, OrbKind, { title: messages.message("orb"), icon: CloudIcon, views: [], configuration: true });
	self.contribute(Translations, messages.translations);
});
