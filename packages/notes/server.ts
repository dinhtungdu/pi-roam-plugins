import { allow, constant, defineFacet, deny, invalid, nullable } from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { placeAccess } from "@earendil-works/pi-roam/v1/server/files";
import { NoteAt, NoteKind, VaultNotes } from "./contract.ts";
import { messages } from "./messages.ts";
import { notesPlugin } from "./plugin.ts";
import { notesIn, vaultsOn } from "./vaults.ts";

const At = notesPlugin.thingValue(NoteKind, "at", { version: 1, schema: nullable(NoteAt), empty: null });

export default defineFacet((host) => {
	thingServer(host, NoteKind, {
		values: [At],
		implement: ({ thing, self }) => {
			const at = At.at(self, thing);
			return { at: () => at.value, set: (next, ctx) => at.update(() => next, ctx) };
		},
		making: async ({ thing, input }, ctx) => {
			await At.start(thing, input, ctx);
		},
	});
	host.serve(
		VaultNotes,
		({ workspace, machine }, _principal, _admitted, self) => {
			const things = self.get(Things, {});
			const keep = self.registry(MachineConnections);
			return {
				list: async (_args, ctx) => {
					const at = await reachMachine(things, keep.value, workspace, machine, ctx);
					if (at === undefined) throw invalid("args", `notes: machine ${machine} can't be reached`);
					const vaults = await vaultsOn(at, ctx);
					const notes = (await Promise.all(vaults.map((vault) => notesIn(at, vault, ctx)))).flat();
					return { vaults: vaults.length, notes: notes.sort((a, b) => b.modified - a.modified) };
				},
			};
		},
		{
			admit: (params, principal, self) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "person") return constant(OUT);
				return self.derive([placeAccess(params, caller, self)], ([access]) => (access.kind === "use" ? IN : OUT));
			},
		},
	);
});

const IN = allow({});
const OUT = deny("notes: only for a person who may use the machine", messages.message("needsUse"));
