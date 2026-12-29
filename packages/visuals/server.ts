// The list the page reads, and the frame sketches are drawn in.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Http, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { AwakeSessions } from "./sessions.ts";
import { SKETCH_FRAME, SKETCH_PATH, sketchHeaders } from "./sketch.ts";

export default defineFacet((host, self) => {
	serveSelections(host, [AwakeSessions]);
	self.contribute(Http, {
		// The Pi's page frames it; the route is its own origin's, sandboxed by its own CSP.
		csp: { "frame-src": ["'self'"] },
		routes: {
			// The same for everyone and holding nothing: what it shows, the page posts into it.
			[`GET ${SKETCH_PATH}`]: {
				public: true,
				handler: async (request) => ({ kind: "html", body: SKETCH_FRAME, headers: sketchHeaders(request.framer) }),
			},
		},
	});
});
