// An open page as a file, for whoever may open it.
import { bool, method, nullable, obj, Server, str, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { pageBarPlugin } from "./plugin.ts";

export const PageAsFile = pageBarPlugin.remote("file", {
	version: 1,
	params: { workspace: WorkspaceId, thing: ThingId },
	hostAddress: () => Server(),
	admission: obj({ kind: str(), name: str() }),
	state: {
		/** Whether its kind can be a file at all. */
		can: bool(),
	},
	methods: {
		/** Its newest version; `null` where its kind has no file. */
		read: method(obj({}), nullable(obj({ name: str(), type: str(), text: str() }))),
	},
});
