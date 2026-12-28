// A thread's steps as data: how a change lands on them (`planned`), and which one it is at (`stepNow`).

import type { Plan } from "./contract.ts";

/** No steps given, or none any more. */
export const NO_PLAN: Plan = { steps: [], done: 0 };

/** `before` with new `steps` (none of them done, unless `done` says so), or with `done` of the ones there were. */
export function planned(before: Plan, steps: readonly string[] | undefined, done: number | undefined): Plan {
	const all = steps ?? before.steps;
	return { steps: [...all], done: Math.min(done ?? 0, all.length) };
}

/** The step a thread at work is at, counted from 1; none without steps, or with all of them done. */
export function stepNow(
	plan: Plan | undefined,
): { readonly at: number; readonly of: number; readonly step: string } | undefined {
	const step = plan?.steps[plan.done];
	return plan === undefined || step === undefined ? undefined : { at: plan.done + 1, of: plan.steps.length, step };
}
