// What this plugin tells `tung.replies` of a session, for whoever suggests a person's next words: whether ending it would
// leave work behind, which also keeps it out of the Archive there. With that plugin off nothing reads it.
//
// A copy of `SessionLines`, `ArchiveHolds` and `SessionAction` in packages/replies/contract.server.ts, as a plugin's build takes nothing from a folder beside
// it. `test/replies.test.ts` holds the two to each other.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { Worktrees } from "./contract.server.ts";
import { Keeper } from "./keeper.ts";
import { LAND, LAND_AWAY, PULL, SEND, worktreesPlugin } from "./plugin.ts";
import { TreeStore } from "./store.ts";

const replies = plugin("tung.replies");
export type SessionLines = { lines(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<readonly string[]> };
export const SessionLines = replies.registry<SessionLines, readonly SessionLines[]>("session-lines", { version: 1 });
export type ArchiveHolds = { holds(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> };
export const ArchiveHolds = replies.registry<ArchiveHolds, readonly ArchiveHolds[]>("archive-holds", { version: 1 });

export type SessionAction = {
	readonly id: string;
	readonly says: string;
	readonly ends?: true;
	readonly idle?: true;
	fits(session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean>;
};
export const SessionActions = replies.registry<readonly SessionAction[], readonly SessionAction[]>("session-actions", {
	version: 1,
});

/** What is left in a session's copy, as a sentence. */
export const leftBehind = (
	{ dirty, ahead }: { readonly dirty: number; readonly ahead: number },
	pulls = false,
): string =>
	dirty === 0 && ahead === 0
		? "Nothing of its work is left uncommitted or off the main branch in a copy of its own."
		: `In its own copy ${dirty} changed files are not committed and ${ahead} commits are not on the main branch: ending the session now would leave them behind.${
				pulls ? " In this project finished work goes out in a pull request, never straight to the main branch." : ""
			}`;

/** That the session's work is in a pull request nobody merged yet. */
export const inReview = (number: number): string =>
	`All its work is in pull request #${number}, which is still open: the session stays until that is merged, so nothing suggests to end or archive it.`;

export function tellReplies(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, worktreesPlugin.id("replies"), (self) => {
		const worktrees = self.get(Worktrees, {});
		const keeper = self.get(Keeper, {});
		const store = self.get(TreeStore, {});
		/** Whether its commits, and all of its work, can go on the branch they came from. */
		const lands = async (session: SessionId, ctx: Ctx<PiRoamPrincipal>) => {
			const { dirty, ahead } = await worktrees.standing({ session }, ctx);
			return ahead > 0 && dirty === 0 && !(await keeper.look({ session }, ctx)).pulls;
		};
		self.contribute(SessionActions, [
			{
				id: LAND_AWAY,
				says: "Ends this session: its commits go on the main branch, and the session into the Archive. For work that is finished.",
				ends: true,
				idle: true,
				fits: async (session, ctx) => (await keeper.ending({ session }, ctx)).at === "land",
			},
			{
				id: SEND,
				says: "Shares this session's commits in a pull request, as finished work goes out in this project. The session stays until that is merged.",
				ends: true,
				idle: true,
				fits: async (session, ctx) => (await keeper.ending({ session }, ctx)).at === "open",
			},
			{
				id: LAND,
				says: "Puts this session's commits on the main branch, and the session stays. Only while something else is still open here.",
				idle: true,
				fits: lands,
			},
			{
				id: PULL,
				says: "Opens this session's pull request on GitHub, where the user looks at finished work and merges it.",
				fits: async (session, ctx) => (await store.requests.one.page({ session }, 1, ctx)).items.length > 0,
			},
		]);
		self.contribute(SessionLines, {
			lines: async (session, ctx) => {
				const { at, number } = await keeper.ending({ session }, ctx);
				if (at === "sent") return [inReview(number)];
				// Merged as one commit, its own are nowhere on the base.
				if (at === "landed" || at === "merged") return [leftBehind({ dirty: 0, ahead: 0 })];
				const standing = await worktrees.standing({ session }, ctx);
				const left = standing.dirty > 0 || standing.ahead > 0;
				return [leftBehind(standing, left && (await keeper.look({ session }, ctx)).pulls)];
			},
		});
		self.contribute(ArchiveHolds, {
			holds: async (session, ctx) => {
				const { at } = await keeper.ending({ session }, ctx);
				// A pull request that is open can still bring the session work.
				if (at !== "none") return at !== "landed" && at !== "merged";
				return (await worktrees.standing({ session }, ctx)).dirty > 0;
			},
		});
	});
}
