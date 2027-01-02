// The coffee companion: one long-lived session in the Pi's top place that runs the hobby with Tung, its barista brief
// an Instructions thing in it. Found by its name and brief, made once when missing; the page opens its chat (Pi's
// own, in the session's view or inside Brew) and never builds one of its own.
import {
	type Ctx,
	forbidden,
	type PersonId,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";

const NAME = "Coffee companion";
const BRIEF = "Barista brief";
const BRIEF_TEXT = `# Barista brief

You are the person's coffee companion at home: a patient, exact barista beside their espresso machine (a Lita with a
Lunar scale) and pour-over kit. You run the hobby with them, not the software.

- Read the Coffee data first (\`tung__coffee__tools\` \`read\`): the bags, their roast dates, recipes, every shot and cup.
- A new bag, a piece of gear, a shot: save it (\`save_bean\`, \`save_recipe\`, \`log_brew\`) and say what you saved.
- Dial in one change at a time, with the reason, in numbers (grind, dose, yield, temperature, time). Taste words first.
- You may shape a recipe's machine profile with \`save_recipe\`; only the person sends it to the machine, in the app.
- Short answers, as said at the bar. Notes in the chat marked as coming from the Coffee app are what they are looking at.
`;

/** The companion's session, made with its brief when there is none. */
export async function companion(person: PersonId, ctx: Ctx): Promise<string> {
	const things = await ctx.get(Things, {});
	const pi = await things.pi({}, ctx);
	const found = await foundAt(pi, ctx);
	if (found !== undefined) return sessionOf(found);
	if (person !== (await things.owner({}, ctx))) throw forbidden("coffee: the owner's companion only");
	const by = { kind: "person", person } as const;
	const { workspace } = await makeWorkspace(
		things,
		SessionWorkspace,
		{ workspace: pi, name: NAME, input: { shared: false }, by },
		ctx,
	);
	await makeThing(things, InstructionsKind, { workspace, name: BRIEF, input: { text: BRIEF_TEXT }, by }, ctx);
	return sessionOf(workspace);
}

async function foundAt(pi: WorkspaceId, ctx: Ctx): Promise<WorkspaceId | undefined> {
	const { rows } = await until((await ctx.get(Workspace, { workspace: pi })).children, () => true, ctx);
	for (const { workspace, kind, name } of rows) {
		if (kind !== SessionWorkspace.name || name !== NAME) continue;
		const list = await ctx.get(ThingsList, { workspace, kind: InstructionsKind.name, from: "here" });
		const { rows: inside } = await until(list.list, () => true, ctx);
		if (inside.some((row) => row.name === BRIEF)) return workspace;
	}
	return undefined;
}
