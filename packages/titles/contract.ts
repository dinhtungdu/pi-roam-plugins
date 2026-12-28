// What the page asks a session's worker: a line for each run of the agent's work it shows.
import { arr, int, method, nullable, obj, Session, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { titlesPlugin } from "./plugin.ts";

/** A run by its last step, as Pi names it (a call's id, `t:<time>` for a thought), and the entry it lies before. */
export const RunAsked = obj({ last: str({ min: 1, max: 400 }), before: nullable(int()) });
export type RunAsked = Static<typeof RunAsked>;

/** How many runs are asked about at once: they share one request to the model. */
export const RUNS_MAX = 10;

/** A line for each run asked about, in order; `""`: there is none to be had; `null`: ask again, it isn't written yet. */
export const Doings = titlesPlugin.remote("doings", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {},
	methods: { lines: method(obj({ runs: arr(RunAsked, { min: 1, max: RUNS_MAX }) }), arr(nullable(str()))) },
	ticks: { send: { gives: ["lines"] } },
});
