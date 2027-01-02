// Coffee on the page: the app, its tools' switches in a place's Settings, and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, CheckRow } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { CoffeeAppView, CoffeeIcon } from "./app.tsx";
import { CoffeeApp, CoffeeToolsKind, SWITCHES } from "./contract.ts";
import { coffeeMentions } from "./mention-web.tsx";
import { messages } from "./messages.ts";
import { CoffeeRoute } from "./route.ts";

export default defineFacet((_host, self) => {
	appView(self, {
		id: CoffeeApp,
		title: messages.message("app"),
		icon: CoffeeIcon,
		component: CoffeeAppView,
		route: CoffeeRoute,
	});
	self.contribute(Translations, messages.translations);
	coffeeMentions(self);
	switchesPage(self, CoffeeToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: CoffeeIcon,
		switches: SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			read: { label: messages.message("toolRead") },
			save_bean: { label: messages.message("toolBean") },
			save_recipe: { label: messages.message("toolRecipe") },
			log_brew: { label: messages.message("toolBrew") },
		},
	});
});
