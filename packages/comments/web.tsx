// Comments in the row of icons on every open page, and how a comment stands in the conversation of the agent it asks.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components } from "@earendil-works/pi-roam/v1/web";
import { entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { CommentEntry } from "./contract.ts";
import { InChat } from "./in-chat.tsx";
import { Comments } from "./layer.tsx";
import { messages } from "./messages.ts";
import { pageTool } from "./page-tools.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	collect(self, Components, [pageTool("tung.comments", Comments)]);
	entryRenderer(self, CommentEntry, InChat);
});
