// A copy of packages/assistants/contract.server.ts, as a plugin's build takes nothing from a folder beside it: Coffee's
// barista is an entry of `Cast`, and a bag is read by handing it to him (`HandOff`). With Assistants off nobody reads the
// entry, and a hand-off waits: Coffee gives up on it after a while.
import { arr, bool, method, obj, plugin, Server, str } from "@earendil-works/pi-roam/v1";

type Say = "free" | "ask" | "never";

/** An assistant: `character.ts` in packages/assistants says each field. */
export type Assistant = {
	readonly id: string;
	readonly name: string;
	readonly who: string;
	readonly brief?: string;
	readonly lines: { readonly asks: string; readonly failed: string; readonly looks: string; readonly runs: string };
	readonly look: {
		readonly small: string;
		readonly head: string;
		readonly body: string;
		readonly nightcap: string;
		readonly eyes: readonly (readonly number[])[];
		readonly feet: readonly number[];
		readonly kit?: "butler" | "barista";
	};
	readonly apps?: readonly string[];
	readonly may?: {
		readonly read?: Say;
		readonly work?: Say;
		readonly write?: Say;
		readonly settings?: Say;
		readonly delete?: Say;
		readonly people?: Say;
	};
};

/** The assistants there are, one entry each; Alfred is Assistants' own. */
export const Cast = plugin("tung.assistants").registry<Assistant, readonly Assistant[]>("cast", { version: 1 });

/** A job for an assistant, as the person: `text` with `files` (paths on This device) goes to his conversation, not shown in a window. */
export const HandOff = plugin("tung.assistants").remote("hand-off", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		/** False: there is no such assistant, or he may not be made now (no model yet). */
		give: method(
			obj({ assistant: str(), text: str({ min: 1, max: 50_000 }), files: arr(obj({ path: str(), name: str() })) }),
			bool(),
		),
	},
});
