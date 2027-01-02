// The coordinator plugin on the page: the coordinated workspace's look and make form, the Coordinator's Settings part
// (its goal and limit), the app (a chat beside its threads, or at home the reader's coordinators), its tile on Home,
// how reports and the agents' tools look in a transcript, and the plugin's texts.

import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	appView,
	CheckRow,
	Components,
	PluginTexts,
	pageHold,
	requestForm,
	thingPage,
	workspacePage,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions, CodingRailRows } from "@earendil-works/pi-roam/v1/web/coding";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { composerPart, entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { CoordinatorAppView } from "./app.tsx";
import { AskedInChat } from "./asked-in-chat.tsx";
import { coordinatorCards } from "./cards.ts";
import {
	COORDINATOR_SWITCHES,
	CoordinatedWorkspace,
	CoordinatorApp,
	CoordinatorKind,
	CoordinatorToolsKind,
	CoordinatorView,
	GrowRequest,
	ReportEntry,
} from "./contract.ts";
import { SaysDone } from "./done.tsx";
import { Grow, GrowCard, GrowSheet } from "./grow.tsx";
import { CoordinatorTile } from "./home-tile.tsx";
import { CoordinatorInCoding, IN_CODING_READ } from "./in-coding.tsx";
import { CoordinatorMake } from "./make.tsx";
import { messages } from "./messages.ts";
import { ON_HOME } from "./on-home.tsx";
import { coordinatorPlugin } from "./plugin.ts";
import { COORDINATOR_RAIL_ROW, OpensGoal } from "./rail-acts.tsx";
import { ReportBody } from "./report-entry.tsx";
import { appRoute, SETTINGS } from "./route.ts";
import { CoordinatorSettings, SETTINGS_READ } from "./settings.tsx";
import { CoordinatorIcon } from "./sign.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(PluginTexts, [
		{
			locale: "de",
			plugins: {
				[coordinatorPlugin.name]: {
					title: "Koordinator",
					description:
						"Eine Unterhaltung, die die Arbeit koordiniert: Sie teilt sie in Threads auf, jeder eine eigene Sitzung, " +
						"und alle sehen, welche arbeiten, auf sie warten oder fertig sind.",
				},
			},
		},
	]);
	workspacePage(self, CoordinatedWorkspace, {
		title: messages.message("workspace"),
		icon: CoordinatorIcon,
		make: { component: CoordinatorMake },
		views: [
			{
				id: CoordinatorView,
				title: messages.message("coordinator"),
				component: CoordinatorInCoding,
				read: IN_CODING_READ,
				route: appRoute,
			},
		],
	});
	thingPage(self, CoordinatorKind, {
		title: messages.message("coordinator"),
		icon: CoordinatorIcon,
		views: [],
		configuration: true,
		settings: { component: CoordinatorSettings, read: SETTINGS_READ },
	});
	switchesPage(self, CoordinatorToolsKind, {
		makeRow: CheckRow,
		title: messages.message("toolsTitle"),
		icon: CoordinatorIcon,
		switches: COORDINATOR_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: { make: { label: messages.message("toolMake") } },
	});
	appView(self, {
		id: CoordinatorApp,
		title: messages.message("app"),
		icon: CoordinatorIcon,
		component: CoordinatorAppView,
		route: appRoute,
		settingsPiece: SETTINGS,
	});
	composerPart(self, { slot: "below", part: coordinatorPlugin.id("asked"), component: AskedInChat });
	collect(self, Components, [ON_HOME]);
	pageHold(self, SaysDone);
	pageHold(self, GrowSheet);
	pageHold(self, OpensGoal);
	self.contribute(CodingRailRows, [COORDINATOR_RAIL_ROW]);
	self.contribute(CodingRailActions, [Grow]);
	requestForm(self, GrowRequest, GrowCard, { icon: CoordinatorIcon, title: messages.message("growTitle") });
	entryRenderer(self, ReportEntry, ReportBody);
	coordinatorCards(self);
	homePart(self, { slot: "tile", part: coordinatorPlugin.id("tile"), component: CoordinatorTile });
});
