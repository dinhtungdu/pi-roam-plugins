// Who "@pi" is: the agent of the session the page is open in. The same thread, seen from another session, names that agent by its session, and
// a comment that asks nobody says so, with one press to ask somebody. COMMENTS_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { mentionPart, PartyMention } from "@earendil-works/pi-roam/v1/mentions";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { MyAssistants } from "../../assistants/contract.ts";
import { startOn, worldOf } from "../../coordinator/test/world.ts";
import { ThingComments } from "../contract.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.COMMENTS_SHOTS;
const WITH = process.env.COMMENTS_WITH?.split(",") ?? [];
const ANCHOR = { kind: "words", quote: "nine euros", before: "", after: "", section: "", tag: "", path: "" } as const;

for (const viewport of [DESKTOP, PHONE])
	describe(`who is asked, on ${viewport === PHONE ? "a phone" : "a desktop"}`, { skip: BROWSER_SKIP }, () => {
		it("is named from where one looks", async () => {
			const page = await openPage(
				{
					plugins: [at("../"), at("../../page-bar/"), at("../../assistants/"), TEST_MODEL_PROVIDER, ...WITH],
					as: owner,
					viewport,
				},
				context,
			);
			const b = page.browser;
			const shot = async (name: string) => {
				if (SHOTS === undefined) return;
				await new Promise((done) => setTimeout(done, 600));
				await b.screenshot(`${SHOTS}/${viewport === PHONE ? "phone" : "desktop"}-names-${name}.png`);
			};
			const press = async (selector: string) => {
				await b.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
				await b.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
			};
			const names = `[...document.querySelectorAll("[data-comments-by=agent] time")].map((time) => time.previousElementSibling.textContent)`;
			const says = `document.querySelector("[data-comments-thread]")?.innerText ?? ""`;
			const box = `(document.querySelector("[data-comments-box] [contenteditable=true]")?.innerText ?? "")`;
			const nobody = `document.querySelector("[data-comments-nobody]")`;
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const { pi, kiln, shop, thing, model } = await page.server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const pi = await things.pi({}, ctx);
					const provider = await testModelProvider(
						page.server,
						{ workspace: pi, by: page.as, script: ["Yes."] },
						ctx,
					);
					const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
					const kiln = await makeWorkspace(
						things,
						SessionWorkspace,
						{ workspace: pi, name: "Kiln", input, by },
						ctx,
					);
					const shop = await makeWorkspace(
						things,
						SessionWorkspace,
						{ workspace: pi, name: "Shop", input, by },
						ctx,
					);
					const html = "<h1>Plan</h1><p>Each firing costs nine euros.</p>";
					const { thing } = await makeThing(
						things,
						WidgetKind,
						{ workspace: pi, name: "Plan", input: { html }, by },
						ctx,
					);
					return { model: input.model, pi, kiln: kiln.workspace, shop: shop.workspace, thing };
				}, context);
				// An assistant lives on the model new sessions have.
				await startOn(await worldOf(page.server), model);
				// Asked as "@pi" from Kiln.
				await (await page.server.client(page.as, context)).root(async (ctx) => {
					await (await ctx.get(MyAssistants, {})).call({ character: "alfred" }, ctx);
					const pis = mentionPart(PartyMention, { kind: "agent", session: sessionOf(kiln) }, "pi");
					await (await ctx.get(ThingComments, { workspace: kiln, thing })).start(
						{ anchor: ANCHOR, parts: [pis, " with the clay?"] },
						ctx,
					);
				}, context);
				const open = async (workspace: typeof pi, path: readonly (typeof pi)[]) => {
					await page.open(targetPath(path, { kind: "thing", workspace, thing }));
					await press("[data-page-button=comment]");
					await press("[data-comments-place]");
					await b.wait(`${names}.length === 1`);
				};
				await open(kiln, [pi, kiln]);
				await b.wait(`${names}[0] === "Pi" && (${says}).includes("@pi with")`);
				await b.wait(`${box}.includes("@pi")`);
				assert.equal(await b.evaluate(`${nobody} === null`), true);
				await shot("1-kiln");

				await open(shop, [pi, shop]);
				await b.wait(`${names}[0] === "Kiln" && (${says}).includes("@Kiln with")`);
				await b.wait(`${box}.includes("Kiln")`);
				await shot("2-shop");

				// Outside a session nobody is beside: a new comment is a note until somebody is asked.
				await page.open(targetPath([pi], { kind: "thing", workspace: pi, thing }));
				await press("[data-page-button=comment]");
				await b.wait(`document.querySelector("[data-comments-place]") !== null`);
				const frame = await b.box("iframe");
				const spot = { x: frame.x + 40, y: frame.y + 26, button: "left", clickCount: 1 } as const;
				for (const type of ["mousePressed", "mouseReleased"])
					await b.call("Input.dispatchMouseEvent", { type, ...spot });
				await b.wait(`document.querySelector("[data-comments-panel=new]") !== null && ${nobody} !== null`);
				await shot("3-nobody");
				await press("[data-comments-ask=Alfred]");
				await b.wait(`${box}.includes("Alfred") && ${nobody} === null`);
				// In a session the name taken out leaves a note too, and one press puts it back.
				await open(kiln, [pi, kiln]);
				await b.wait(`${box}.includes("@pi")`);
				await b.settled("[data-comments-box]");
				await b.click("[data-comments-box] [contenteditable=true]");
				await b.wait(`document.activeElement?.closest("[data-comments-box]") != null`);
				await b.evaluate(`document.execCommand("selectAll"), document.execCommand("delete")`);
				await b.wait(`${nobody}?.innerText.includes("Ask Pi")`);
				await shot("4-taken-out");
				await press("[data-comments-ask=Pi]");
				await b.wait(`${box}.includes("@pi") && ${nobody} === null`);
				assert.deepEqual(b.errors, []);
			} finally {
				await page.close(context);
			}
		});
	});
