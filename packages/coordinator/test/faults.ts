// What went wrong in a Pi under test. Something this plugin tells another that isn't there waits unread, and Pi says so
// once: with the other installed and off it says nothing.
type Fault = { readonly kind: string; readonly error?: unknown };

export const faults = <E extends Fault>(errors: readonly E[]): readonly E[] =>
	errors.filter(({ error }) => (error as Partial<Fault> | undefined)?.kind !== "registry_undeclared");
