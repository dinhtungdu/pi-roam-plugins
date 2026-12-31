// The assistants on the page.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, command, componentOf, pageHold, requestForm } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { AskAssistant } from "./ask.ts";
import { Ask, Assistants, OwnFaces } from "./assistants.tsx";
import { MayI } from "./contract.ts";
import { ItsActs, Memory } from "./its-acts.tsx";
import { MentionAssistant } from "./mention-him.ts";
import { assistantMention, HimToMention } from "./mention-web.ts";
import { messages } from "./messages.ts";
import { ownActs } from "./own-acts.ts";
import { ownFace } from "./own-face.ts";
import { PermissionSheets, Permissions } from "./permissions.tsx";
import { assistantsPlugin } from "./plugin.ts";
import { AskHim, QuoteHand } from "./quote.tsx";
import { Shares } from "./shared.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, { slot: "below", part: assistantsPlugin.id("quote"), component: QuoteHand });
	collect(self, Components, [
		componentOf(AskAssistant, AskHim),
		componentOf(MentionAssistant, HimToMention),
		ownFace("tung.assistants", OwnFaces),
		ownActs("tung.assistants", ItsActs),
	]);
	self.contribute(CodingRailActions, [Memory, Permissions]);
	command(self, Ask);
	assistantMention(self);
	pageHold(self, Assistants);
	pageHold(self, PermissionSheets);
	pageHold(self, Shares);
	requestForm(self, MayI);
});
