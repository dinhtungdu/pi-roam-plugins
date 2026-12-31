// A thing's public link, as the page's Share holds it.
import { bool, method, nullable, obj, Server, str, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { linksPlugin } from "./plugin.ts";

/** The link of `thing` at `workspace`, for a person who may share there. */
export const PublicLink = linksPlugin.remote("link", {
	version: 1,
	params: { workspace: WorkspaceId, thing: ThingId },
	hostAddress: () => Server(),
	admission: obj({ kind: str() }),
	state: {
		/** Whether its kind has a public view at all. */
		can: bool(),
		/** Its address, whole; `null` while it is off. */
		url: nullable(str()),
	},
	methods: {
		/** Turns it on, with a new address, or off: the old address then never works again. */
		set: method(obj({ on: bool() })),
	},
});
