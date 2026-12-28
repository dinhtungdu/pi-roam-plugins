// What a coordinator draws opens in Pi, beside its chat: a document at a press on its row. With Visuals on, which draws it.
// Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; COORDINATOR_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";
import { coordinatorAnswering, modelAnswering, pluginCopy, say, steering, worldOf } from "./world.ts";

const SHOTS = process.env.COORDINATOR_SHOTS;
const drawn = (note: string) => `The opening has moved. The menu and the permits don't depend on the day.

\`\`\`openui-lang
root = Col([head, a, offer, b, c, all])
head = Title("Updated", "sm")
a = Pressable([Row([aText, Spacer(), Icon("chevron-right", "sm", "muted")])], @OpenUrl("${note}"))
aText = Col([Text("186 Coffee notes", "sm", null, "medium"), Text("The opening is now 10 March", "sm", "muted")], 0)
offer = Title("Suggested threads", "sm")
b = Row([bText, Spacer(), Button("Start", @ToAssistant("Start: Move the first delivery"), "outline")])
bText = Col([Text("Move the first delivery", "sm", null, "medium"), Text("Dalat Farm still has 1 March", "sm", "muted")], 0)
c = Row([cText, Spacer(), Button("Start", @ToAssistant("Start: Tell the sign painter"), "outline")])
cText = Col([Text("Tell the sign painter", "sm", null, "medium"), Text("He planned for the end of February", "sm", "muted")], 0)
all = Button("Start both")
\`\`\``;

for (const viewport of [PHONE, DESKTOP])
	it(
		`opens what is drawn, on ${viewport === PHONE ? "a phone" : "a desktop"}`,
		{ skip: BROWSER_SKIP, timeout: 55_000 },
		async () => {
			const plugin = await pluginCopy();
			const beside = ["studio", "visuals"].map((name) => fileURLToPath(new URL(`../../${name}/`, import.meta.url)));
			const page = await openPage(
				{
					plugins: [plugin, ...beside, TEST_MODEL_PROVIDER],
					leaveOut: ["onboarding"],
					as: owner,
					viewport,
					colorScheme: "light",
				},
				context,
			);
			const b = page.browser;
			const shot = async (name: string) => {
				if (SHOTS === undefined) return;
				await new Promise((done) => setTimeout(done, 900));
				const clip = await b.evaluate<object>("({ x: 0, y: 0, width: innerWidth, height: innerHeight, scale: 2 })");
				const { data } = (await b.call("Page.captureScreenshot", { format: "png", clip })) as { data: string };
				writeFileSync(
					join(SHOTS, `${viewport === PHONE ? "phone" : "desktop"}-${name}.png`),
					Buffer.from(data, "base64"),
				);
			};
			try {
				const world = await worldOf(page.server);
				const at = await coordinatorAnswering(world, ["Hi."], { name: "186 Coffee", goal: "Open the café" });
				const note = await steering(world, world.owner, at.session, async ({ agent }, ctx) => {
					const place = withTicks(await ctx.get(Workspace, { workspace: at.place }), "make")!;
					const input = { markdown: "# 186 Coffee\n\nOpens on 10 March." };
					const { thing } = await place.makeThing(
						{ kind: DocumentKind.name, name: "186 Coffee notes", input },
						ctx,
					);
					const model = await modelAnswering(world, [drawn(`pi:${at.place}/${thing}`)]);
					await withTicks(agent, "configure")!.setModel({ model }, ctx);
					return thing;
				});
				await say(world, at.session, "We open on 10 March instead");
				await page.open(`/at/w/${at.place}`);
				await b.wait(`document.querySelector("[data-tung-drawing='done'] .openui-intelligent-pressable") !== null`);
				await shot("drawn");
				await b.evaluate(
					`document.querySelector("[data-tung-drawing='done'] .openui-intelligent-pressable").click()`,
				);
				await b.wait(`location.pathname.includes(${JSON.stringify(note)})`);
				await b.wait(`document.body.textContent.includes("Opens on 10 March.")`);
				await b.wait(`document.querySelector("[data-coordinator-screen]") !== null`);
				await shot("drawn-open");
				await b.back();
				await b.wait(`document.querySelector("[data-tung-drawing='done']")?.checkVisibility() === true`);
				assert.deepEqual(b.errors, []);
			} finally {
				await page.close(context);
				await rm(plugin, { recursive: true, force: true });
			}
		},
	);
