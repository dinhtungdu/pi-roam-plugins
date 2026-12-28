// What each run of the agent's work did, on every page.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { RunDoings } from "./doings.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, RunDoings);
});
