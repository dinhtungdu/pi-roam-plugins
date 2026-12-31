import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ShareParts } from "@earendil-works/pi-roam/v1/web/things";
import { messages } from "./messages.ts";
import { linksPlugin } from "./plugin.ts";
import { PublicLinkPart } from "./share.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(ShareParts, [
		{ slot: "share", part: linksPlugin.id("public"), order: 20, component: PublicLinkPart },
	]);
});
