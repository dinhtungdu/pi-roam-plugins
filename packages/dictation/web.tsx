// The microphone in every composer and every field for longer words, and for other plugins a way to begin with it.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, pageHold } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Areas } from "./areas.tsx";
import { BeginDictation } from "./begin.ts";
import { Begin, Dictate } from "./dictate.tsx";
import { messages } from "./messages.ts";
import { dictationPlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: dictationPlugin.id("dictate"), component: Dictate });
	pageHold(self, Areas);
	self.contribute(Components, [componentOf(BeginDictation, Begin)]);
	self.contribute(Translations, messages.translations);
});
