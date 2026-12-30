// The microphone in every composer and every field for longer words, and for other plugins a way to begin with it.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, pageHold } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Areas } from "./areas.tsx";
import { BeginDictation } from "./begin.ts";
import { Begin, Dictate } from "./dictate.tsx";
import { messages } from "./messages.ts";
import { dictationPlugin } from "./plugin.ts";
import { VoiceKeeper } from "./voice/keeper.tsx";
import { VoiceSettings } from "./voice/settings.tsx";
import { WaveIcon } from "./voice/wave-button.tsx";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "controls", part: dictationPlugin.id("dictate"), component: Dictate });
	pageHold(self, Areas);
	pageHold(self, VoiceKeeper);
	preferenceSection(self, {
		name: "voice",
		title: messages.message("voiceMode"),
		icon: WaveIcon,
		component: VoiceSettings,
	});
	self.contribute(Components, [componentOf(BeginDictation, Begin)]);
	self.contribute(Translations, messages.translations);
});
