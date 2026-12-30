import {
	agentTool,
	compareNames,
	contribute,
	defineFacet,
	obj,
	opt,
	PublicBase,
	str,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { chord, defineExtension, section } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	HarnessPlugins,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingHarness,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { thingMention } from "@earendil-works/pi-roam/v1/worker/mentions";
import { NoteId, NoteKind, NotePath } from "./contract.ts";
import { notesPlugin } from "./plugin.ts";
import { KEEPING, lineOf, linking, told } from "./told.ts";

/** Where Pi's addresses start when it has no public one: the page's own, as Pi serves it on This device. */
const LOCAL = "http://localhost:3141";

export default defineFacet((host, self) => {
	// Every agent: how to hand a person a note so that it opens in Pi.
	contribute(host, notesPlugin.id("linking"), (own) => {
		const base = own.get(PublicBase, {});
		own.contribute(HarnessPlugins, [
			defineExtension({
				name: notesPlugin.id("linking"),
				sections: [section("note_links", () => linking(base.base.value ?? base.host.value ?? LOCAL))],
			}),
		]);
	});
	thingHarness(self, NoteKind, (things) => ({
		prompt: [
			{
				key: "vault_notes",
				render: () => {
					const notes = things.flatMap(({ ref, thing }) => {
						const at = withTicks(ref, "read")?.at.value;
						return at == null ? [] : [{ thing, name: ref.name.value, at }];
					});
					return told(notes.sort(compareNames));
				},
			},
		],
	}));
	thingTools(self, NoteKind, {
		description: "Notes: puts a note of the person's Obsidian vault at a place, where its agents know of it.",
		tools: ({ here }) => [make(here)],
	});
	thingMention(self, NoteKind, {
		expand: async (note) => {
			const at = withTicks(note, "read")?.at.value;
			if (at == null) return { kind: "unavailable" };
			const text = `${lineOf({ name: note.name.value, at })}\nRead the file: its words aren't here.\n\n${KEEPING}`;
			return { kind: "expanded", content: [{ type: "text", text }] };
		},
	});
});

function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			`Puts a note that is already in a vault in your session, or in a place (${WORKSPACE_FROM}); the file stays where it is. ` +
			"`vault` the vault's folder (the one that holds `.obsidian`), a full path; `note` the file's path in it, such as `Daily/12-26.md`; " +
			`\`machine\` the \`pi__environments__this_device\` from ${agentTool(Workspace.name, "things")}. Answers \`{ thing }\`. ${MAKER_NOTE}`,
		parameters: obj({
			workspace: opt(WorkspaceId),
			name: str({ min: 1, max: 200 }),
			machine: MachineId,
			vault: str({ min: 1, max: 1_000, pattern: "^/" }),
			note: NotePath,
		}),
		structuredOutputSchema: obj({ thing: NoteId }),
		execute: async ({ workspace, name, machine, vault, note }, _api, context) =>
			answered({
				thing: await chord(
					(ctx) =>
						makeAsAgents(
							here,
							workspace,
							NoteKind,
							{ name, input: { machine, vault: vault as never, note } },
							ctx,
						),
					context,
				),
			}),
	});
}
