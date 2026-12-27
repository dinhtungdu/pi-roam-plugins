// The worktrees on the page: a part of every message box, a place's settings, and the texts.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CallSplitIcon, Components, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { WorktreeButton } from "./button.tsx";
import { messages } from "./messages.ts";
import { PILLS } from "./pill.ts";
import { offered } from "./pills.web.ts";
import { worktreesPlugin } from "./plugin.ts";
import { sessionSign } from "./session-sign.ts";
import { SettingsKind } from "./settings.ts";
import { SETTINGS_READ, SettingsMake, SettingsPart } from "./settings-part.tsx";
import { ShippedSign } from "./sign.tsx";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "footer", part: worktreesPlugin.id("button"), component: WorktreeButton });
	thingPage(self, SettingsKind, {
		title: messages.message("settings"),
		icon: CallSplitIcon,
		views: [],
		configuration: true,
		make: { component: SettingsMake },
		settings: { component: SettingsPart, read: SETTINGS_READ },
		hiddenLine: messages.message("hiddenLine"),
	});
	collect(self, Components, [...offered(PILLS), sessionSign(worktreesPlugin.name, ShippedSign)]);
	self.contribute(Translations, messages.translations);
});
