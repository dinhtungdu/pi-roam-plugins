// What voice mode asks of a session's agent.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { serveVoiceMode, voiceExtension } from "./voice/mode.ts";

export default defineFacet((host, self) => {
	self.contribute(HarnessPlugins, [voiceExtension]);
	serveVoiceMode(host);
});
