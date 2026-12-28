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
import { type ComponentType, useEffect, useState } from "react";
import { type Ending, Worktree } from "./contract.ts";
import { MergedSign, PullSign } from "./git-signs.tsx";
import { messages } from "./messages.ts";
import type { PillAction } from "./pills.web.ts";
import { LAND, LAND_AWAY, PULL } from "./plugin.ts";

const NOW = ["now"] as const;

/** Who shows how a session's work ends, to look again once a press changed that. */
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
	stirred();
	return { said };
};

const useLand: PillAction["use"] = ({ session }) => {
	const own = useTree(session);
	if (own === "wait" || own === undefined) return own;
	return {
		run: (context) => landing(own.tree.land, own.base, messages.message("pillLanded", own.base), context),
	};
};

/** How the session's work ends: the step still to do, or where it is, with git's sign for it, and the Archive. */
const useEnding: PillAction["use"] = ({ session }) => {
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
		const back = () => {
			if (document.visibilityState === "visible") look();
		};
		look();
		lookers.add(look);
		document.addEventListener("visibilitychange", back);
		return () => {
			gone.abort();
			lookers.delete(look);
			document.removeEventListener("visibilitychange", back);
		};
	}, [ending]);
	if (own === "wait" || (own !== undefined && found === undefined)) return "wait";
	if (own === undefined || !found) return undefined;
	const { base, tree } = own;
	const { number } = found;
	const done = (icon: ComponentType, title: MessageData, said: MessageData) => ({
		title,
		icon,
		run: async () => ({ said }),
	});
	switch (found.at) {
		case "none":
			return undefined;
		case "land":
			return {
				run: (context) => landing(tree.land, base, messages.message("pillLandedAway", base), context),
			};
		case "open":
			return {
				title: messages.message("pillOpen", number),
				icon: CallSplitIcon,
				// Not away yet: its checks and comments are to come, and the pill says where it is from then on.
				run: async (context) => {
					const sent = await tree.publish({}, context).catch((error: unknown) => forAgent(error, base));
					if ("stuck" in sent) return sent;
					stirred();
					return undefined;
				},
			};
		case "landed":
			return done(MergedSign, messages.message("pillDone", base), messages.message("pillLandedAway", base));
		case "sent":
			return done(PullSign, messages.message("pillSent", number), messages.message("pillSentAway", number));
		case "merged":
			return done(MergedSign, messages.message("pillMerged", number), messages.message("pillMergedAway", number));
	}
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
		use: useEnding,
	},
	{
		id: LAND,
		title: messages.message("pillLand"),
		icon: PublishedWithChangesIcon,
		use: useLand,
	},
	{ id: PULL, title: messages.message("pillPull", 0), icon: CallSplitIcon, use: usePull },
];
