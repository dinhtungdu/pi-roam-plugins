// A person comments on a part of a page and on words of a document, Pi answers in the thread, and it is done, reopened and found in the
// list. COMMENTS_SHOTS=<folder> keeps pictures, COMMENTS_WITH=<a plugin's folder> loads one beside it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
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

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BAR = fileURLToPath(new URL("../../page-bar/", import.meta.url));
const SHOTS = process.env.COMMENTS_SHOTS;
const WITH = process.env.COMMENTS_WITH;
const HTML = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{font:16px/1.5 system-ui;margin:24px;max-width:640px}</style>
<h1>Kiln plan</h1><p id="one">The kiln fires at 1,220 degrees and cools for two days.</p><h2>Cost</h2><p>Each firing costs about nine euros in power.</p>
<button id="go" onclick="document.title='pressed'">Order clay</button><p>${"More about glaze. ".repeat(120)}</p>`;

for (const viewport of [DESKTOP, PHONE])
	describe(`comments, on ${viewport === PHONE ? "a phone" : "a desktop"}`, { skip: BROWSER_SKIP }, () => {
		it("are threads at places of a page, answered by Pi", async () => {
			const page = await openPage(
				{ plugins: [ROOT, BAR, TEST_MODEL_PROVIDER, ...(WITH === undefined ? [] : [WITH])], as: owner, viewport },
				context,
			);
			const b = page.browser;
			const shot = async (name: string) => {
				if (SHOTS !== undefined)
					await b.screenshot(`${SHOTS}/${viewport === PHONE ? "phone" : "desktop"}-${name}.png`);
			};
			const press = (selector: string) => b.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
			const there = (selector: string) => b.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const pi = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
				const provider = await testModelProvider(
					page.server,
					{ workspace: pi, by: page.as, script: ["It is **1,220** because of the glaze.", "Two days, yes."] },
					context,
				);
				const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
				const { session, widget, note } = await page.server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const made = await makeWorkspace(
						things,
						SessionWorkspace,
						{ workspace: pi, name: "Kiln", input: { model }, by },
						ctx,
					);
					const workspace = made.workspace as WorkspaceId;
					const one = await makeThing(
						things,
						WidgetKind,
						{ workspace, name: "Kiln plan", input: { html: HTML }, by },
						ctx,
					);
					const two = await makeThing(
						things,
						DocumentKind,
						{
							workspace,
							name: "Notes",
							input: { markdown: "# Notes\n\nGlaze the bowls on *Friday* morning." },
							by,
						},
						ctx,
					);
					return { session: workspace, widget: one.thing, note: two.thing };
				}, context);
				assert.ok(sessionOf(session as never));
				await page.open(targetPath([pi, session], { kind: "thing", workspace: session, thing: widget }));
				await there("[data-page-button=comment]");
				await shot("1-bar");
				await press("[data-page-button=comment]");
				await b.wait(`document.querySelector("iframe") !== null`);
				await new Promise((done) => setTimeout(done, 600));
				const spot = await b.evaluate<{ x: number; y: number }>(
					`(() => { const r = document.querySelector("iframe").getBoundingClientRect(); return { x: r.x + 80, y: r.y + 100 }; })()`,
				);
				for (const type of ["mousePressed", "mouseReleased"])
					await b.call("Input.dispatchMouseEvent", { type, ...spot, button: "left", clickCount: 1 });
				await there("[data-comments-box] [contenteditable=true]");
				await b.wait(`document.querySelector("[data-comments-box]").innerText.includes("@pi")`);
				await shot("2-new");
				// On a phone the keyboard waits for a finger.
				if (viewport === PHONE) {
					// Not while its sheet still slides in.
					await b.settled("[data-comments-box]");
					await b.click("[data-comments-box] [contenteditable=true]");
				}
				await b.call("Input.insertText", { text: "why so hot?" });
				await b.wait(`document.querySelector("[data-comments-box]").innerText.includes("why so hot?")`);
				await b.evaluate(`[...document.querySelectorAll("[data-comments-box] button")].at(-1).click()`);
				await there("[data-comments-thread]");
				await shot("3-sent");
				await b.wait(`document.querySelector("[data-comments-by=agent]") !== null`);
				await shot("4-answered");
				assert.match(
					await b.evaluate<string>(`document.querySelector("[data-comments-thread]").innerText`),
					/why so hot[\s\S]*1,220/,
				);
				assert.equal(await b.evaluate(`document.querySelector("[data-comments-waiting]")`), null);
				await press("[data-comments-done]");
				await b.wait(
					`document.querySelector("[data-comments-panel]") === null && document.querySelector("[data-comments-place]") === null`,
				);
				await press("[data-page-button=more]");
				await there("[data-page-more=all-comments]");
				await there("[data-page-more=share]");
				await press("[data-page-more=all-comments]");
				await there("[data-comments-row]");
				await shot("5-all");
				await press("[data-comments-row]");
				await there("[data-comments-done=yes]");
				await press("[data-comments-done]");
				await there("[data-comments-done=no]");
				await press("[data-page-button=comment]");
				await shot("6-off");

				await page.open(targetPath([pi, session], { kind: "thing", workspace: session, thing: note }));
				await there("[data-page-button=comment]");
				await press("[data-page-button=comment]");
				await new Promise((done) => setTimeout(done, 300));
				await b.evaluate(
					`(() => { const p = document.querySelector("[data-markdown-documents-text] p"); const r = document.createRange(); r.setStart(p.firstChild, 6); r.setEnd(p.firstChild, 15); getSelection().removeAllRanges(); getSelection().addRange(r); p.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); })()`,
				);
				await there("[data-comments-panel=new]");
				assert.equal(await b.evaluate(`document.querySelector("[data-comments-quote]").innerText`), "the bowls");
				await shot("7-document");
				await page.open(targetPath([pi, session], { kind: "workspace", workspace: session }));
				await there("[data-comments-in-chat]");
				await shot("8-chat");
				// A view of another plugin's kind has the row by its marks alone, and is commented on as any other.
				await page.open(targetPath([pi, session], { kind: "workspace", workspace: session }));
				await there("[data-comments-in-chat]");
				await b.evaluate(
					`document.body.insertAdjacentHTML("beforeend", '<div data-page-view="${widget}" style="position:fixed;inset:0;z-index:9;background:Canvas"><div><b>Artifact</b><span data-page-row=""></span></div><article data-page-content=""><p id="art">The kiln fires at 1,220 degrees and cools for two days.</p></article></div>'); 0`,
				);
				await there("[data-page-row] [data-page-button=comment]");
				await press("[data-page-row] [data-page-button=comment]");
				await there("[data-page-view] [data-comments-place]");
				await press("#art");
				await there("[data-comments-panel=new]");
				await shot("9-other-kind");
				assert.deepEqual(b.errors, []);
			} finally {
				await page.close(context);
			}
		});
	});
