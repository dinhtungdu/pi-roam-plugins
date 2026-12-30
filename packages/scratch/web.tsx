// Scratch on the page: the app and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView } from "@earendil-works/pi-roam/v1/web";
import { ScratchApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { ScratchAppView, ScratchIcon } from "./scratch.tsx";

export default defineFacet((_host, self) => {
	appView(self, { id: ScratchApp, title: messages.message("app"), icon: ScratchIcon, component: ScratchAppView });
	self.contribute(Translations, messages.translations);
});
