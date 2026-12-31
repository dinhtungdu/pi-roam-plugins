// The layer over every page and document on the screen, and how a comment stands in the conversation of the agent it asks.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { CommentEntry } from "./contract.ts";
import { InChat } from "./in-chat.tsx";
import { Layers } from "./layer.tsx";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, Layers);
	entryRenderer(self, CommentEntry, InChat);
});
