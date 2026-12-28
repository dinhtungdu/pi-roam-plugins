// What a pill over the message box can do of this plugin's, for `tung.replies`: the page's half. The server's says when it
// fits (`replies.ts`).
import {
	BACKGROUND_CONTEXT,
	type Context,
	type MessageData,
	type SessionId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { CallSplitIcon, PublishedWithChangesIcon, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { type Ending, Worktree } from "./contract.ts";
import { messages } from "./messages.ts";
import type { PillAction } from "./pills.web.ts";
import { LAND, LAND_AWAY, PULL, SEND } from "./plugin.ts";

const NOW = ["now"] as const;

/** The pills that go by how a session's work ends, to look again once a press changed that. */
const lookers = new Set<() => void>();
export const stirred = () => {
	for (const look of lookers) look();
};

/** The session's worktree and the branch it came from. */
function useTree(session: SessionId) {
	const hold = useHeld(Worktree, { session }, NOW);
	if (hold.kind === "loading") return "wait";
	const base = hold.kind === "ready" ? hold.held.data.now?.base : undefined;
	return hold.kind !== "ready" || base === undefined ? undefined : { base, tree: hold.held.plain };
}

/** What git or GitHub itself said no with is for the agent to read; what Pi says in plain words is for the person. */
const forAgent = (error: unknown, base: string) => {
	const said = (error as { details?: { message?: MessageData } } | undefined)?.details?.message;
	const words = said?.key === "git" || said?.key === "github" ? said.params?.[0] : undefined;
	if (words === undefined) throw error;
	return { stuck: messages.message("cantPush"), ask: messages.message("askPush", base, String(words)) };
};

type Land = NonNullable<Exclude<ReturnType<typeof useTree>, "wait">>["tree"]["land"];
/** Puts the commits on the branch they came from, and answers `said`; where both sides changed, the agent can sort it out. */
const landing = async (land: Land, base: string, said: MessageData, context: Context) => {
	const done = await land({}, context).catch((error: unknown) => forAgent(error, base));
	if ("stuck" in done) return done;
	if (done.kind === "conflict")
		return {
			stuck: messages.message("conflicts", base),
			ask: messages.message("askResolve", base, done.files.join(", ")),
		};
	return { said };
};

const useLand: PillAction["use"] = ({ session }) => {
	const own = useTree(session);
	if (own === "wait" || own === undefined) return own;
	return {
		run: async (context) => {
			const done = await landing(own.tree.land, own.base, messages.message("pillLanded", own.base), context);
			stirred();
			return done;
		},
	};
};

/** The session's worktree while its work ends with the step `at`, looked at again when something here changed that. */
function useEnding(session: SessionId, at: Ending["at"]) {
	const own = useTree(session);
	const ending = own === "wait" ? undefined : own?.tree.ending;
	const [found, setFound] = useState<Ending | null>();
	useEffect(() => {
		if (ending === undefined) return;
		const gone = new AbortController();
		let asked = 0;
		const look = () => {
			const mine = ++asked;
			const tell = (now: Ending | null) => {
				if (!gone.signal.aborted && mine === asked) setFound(now);
			};
			ending({}, withAbortSignal(gone.signal, BACKGROUND_CONTEXT)).then(tell, () => tell(null));
		};
		look();
		lookers.add(look);
		return () => {
			gone.abort();
			lookers.delete(look);
		};
	}, [ending]);
	if (own === "wait" || (own !== undefined && found === undefined)) return "wait";
	return own === undefined || found?.at !== at ? undefined : { ...own, number: found.number };
}

const useLandAway: PillAction["use"] = ({ session }) => {
	const own = useEnding(session, "land");
	if (own === "wait" || own === undefined) return own;
	return {
		// Nothing looks again here: the pill has to stay until Replies has put the session away.
		run: (context) => landing(own.tree.land, own.base, messages.message("pillLandedAway", own.base), context),
	};
};

/** The session stays: its checks and comments are to come. */
const useSend: PillAction["use"] = ({ session }) => {
	const own = useEnding(session, "open");
	if (own === "wait" || own === undefined) return own;
	const { base, number, tree } = own;
	return {
		title: messages.message("pillOpen", number),
		run: async (context) => {
			const sent = await tree.publish({}, context).catch((error: unknown) => forAgent(error, base));
			if ("stuck" in sent) return sent;
			stirred();
			return { said: messages.message("signSent", sent.number) };
		},
	};
};

/** Its pull request's page, once GitHub said which: looked up as the pill comes, as a link has to be there at the press. */
const usePull: PillAction["use"] = ({ session }) => {
	const hold = useHeld(Worktree, { session }, NOW);
	const pull = hold.kind === "ready" ? hold.held.plain.pull : undefined;
	const [found, setFound] = useState<{ readonly number: number; readonly url: string } | null>();
	useEffect(() => {
		if (pull === undefined) return;
		const gone = new AbortController();
		pull({}, withAbortSignal(gone.signal, BACKGROUND_CONTEXT)).then(
			(look) => !gone.signal.aborted && setFound(look.pull),
			() => !gone.signal.aborted && setFound(null),
		);
		return () => gone.abort();
	}, [pull]);
	if (hold.kind === "loading" || (pull !== undefined && found === undefined)) return "wait";
	return found ? { title: messages.message("pillPull", found.number), href: found.url } : undefined;
};

export const PILLS: readonly PillAction[] = [
	{
		id: LAND_AWAY,
		title: messages.message("pillLandAway"),
		icon: PublishedWithChangesIcon,
		archives: true,
		use: useLandAway,
	},
	{ id: SEND, title: messages.message("pillOpen", 0), icon: CallSplitIcon, use: useSend },
	{
		id: LAND,
		title: messages.message("pillLand"),
		icon: PublishedWithChangesIcon,
		use: useLand,
	},
	{ id: PULL, title: messages.message("pillPull", 0), icon: CallSplitIcon, use: usePull },
];
