// The tutor on the page: the Tutor app, the tutor workspace's topics, a topic's view, and the texts.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, Components, NeurologyIcon, thingPage, workspacePage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailRows } from "@earendil-works/pi-roam/v1/web/coding";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { TUTOR_RAIL_ROW } from "./coding-rail.tsx";
import { NoteEntry, StudyEntry, TopicKind, TopicsView, TopicView, TutorApp, TutorSpace } from "./contract.ts";
import { TUTOR_HOME_TILE } from "./home-tile.tsx";
import { IN_DOCK } from "./in-dock.tsx";
import { SaidFromNote, StudyStarted } from "./lesson.tsx";
import { messages } from "./messages.ts";
import { ON_HOME } from "./on-home.tsx";
import { TOPIC_READ, TopicScreen } from "./topic-screen.tsx";
import { TopicsScreen } from "./topics-screen.tsx";
import { TutorAppView } from "./tutor-app.tsx";
import { TutorRoute } from "./tutor-route.ts";

export default defineFacet((_host, self) => {
	appView(self, {
		id: TutorApp,
		title: messages.message("app"),
		icon: NeurologyIcon,
		component: TutorAppView,
		route: TutorRoute,
	});
	workspacePage(self, TutorSpace, {
		title: messages.message("space"),
		icon: NeurologyIcon,
		views: [{ id: TopicsView, title: messages.message("topics"), component: TopicsScreen }],
	});
	thingPage(self, TopicKind, {
		title: messages.message("topic"),
		icon: NeurologyIcon,
		views: [
			{
				id: TopicView,
				title: messages.message("topic"),
				area: "main",
				component: TopicScreen,
				read: TOPIC_READ,
			},
		],
	});
	entryRenderer(self, StudyEntry, StudyStarted);
	entryRenderer(self, NoteEntry, SaidFromNote);
	homePart(self, TUTOR_HOME_TILE);
	collect(self, Components, [ON_HOME, IN_DOCK]);
	self.contribute(CodingRailRows, [TUTOR_RAIL_ROW]);
	self.contribute(Translations, messages.translations);
});
