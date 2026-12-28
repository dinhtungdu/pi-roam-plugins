// The assistants on the page.
import { collect, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, command, pageHold, requestForm } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { Ask, Assistants, OwnFaces } from "./assistants.tsx";
import { MayI } from "./contract.ts";
import { ItsActs, Memory } from "./its-acts.tsx";
import { messages } from "./messages.ts";
import { ownActs } from "./own-acts.ts";
import { ownFace } from "./own-face.ts";
import { PermissionSheets, Permissions } from "./permissions.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	collect(self, Components, [ownFace("tung.assistants", OwnFaces), ownActs("tung.assistants", ItsActs)]);
	self.contribute(CodingRailActions, [Memory, Permissions]);
	command(self, Ask);
	pageHold(self, Assistants);
	pageHold(self, PermissionSheets);
	requestForm(self, MayI);
});
