// The row of icons on every open page, with its own two tools.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, pageHold } from "@earendil-works/pi-roam/v1/web";
import { PageBars } from "./bar.tsx";
import { CopyAndDownload } from "./copy.tsx";
import { messages } from "./messages.ts";
import { pageTool } from "./page-tools.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	collect(self, Components, [pageTool("tung.page-bar", CopyAndDownload)]);
	pageHold(self, PageBars);
});
