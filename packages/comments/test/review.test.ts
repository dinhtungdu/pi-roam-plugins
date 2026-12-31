// A person asks for a review in the chat: the agent's comments stand on the page and on the board, each in its place, and one is answered.
// COMMENTS_SHOTS=<folder> keeps pictures, COMMENTS_WITH=<a plugin's folder> loads one beside it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, sessionOf } from "@earendil-works/pi-roam/v1";
import { BoardKind, type ItemId } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.COMMENTS_SHOTS;
const WITH = process.env.COMMENTS_WITH;
const HTML = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{font:16px/1.5 system-ui;margin:24px;max-width:640px}</style>
<h1>Kiln plan</h1><p>The kiln fires at <b>1,220</b> degrees and cools for two days.</p><h2>Cost</h2><p>Each firing costs about nine euros in power &amp; clay.</p><p>Anyone may open the kiln once it is done.</p>`;
const STYLE = { color: "orange", stroke: "medium", fill: "tint" } as const;

for (const viewport of [DESKTOP, PHONE])
	describe(`a review, on ${viewport === PHONE ? "a phone" : "a desktop"}`, { skip: BROWSER_SKIP }, () => {
		it("leaves its remarks in their places", async () => {
			const phone = viewport === PHONE;
			const plugins = [at("../"), at("../../page-bar/"), TEST_MODEL_PROVIDER, ...(WITH === undefined ? [] : [WITH])];
			const page = await openPage({ plugins, as: owner, viewport }, context);
			const b = page.browser;
			const shot = async (name: string) => {
				if (SHOTS === undefined) return;
				await new Promise((done) => setTimeout(done, 500));
				await b.screenshot(`${SHOTS}/${phone ? "phone" : "desktop"}-review-${name}.png`);
			};
			const press = async (selector: string) => {
				await b.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
				await b.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
			};
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const { pi, session, widget, board } = await page.server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const pi = await things.pi({}, ctx);
					const one = await makeThing(
						things,
						WidgetKind,
						{ workspace: pi, name: "Kiln plan", input: { html: HTML }, by },
						ctx,
					);
					const two = await makeThing(things, BoardKind, { workspace: pi, name: "A bowl", input: {}, by }, ctx);
					await (await ctx.get(BoardKind.contract, { workspace: pi, thing: two.thing })).add?.(
						{
							items: [
								{
									id: "box" as ItemId,
									x: 0,
									y: 0,
									w: 130,
									h: 80,
									rotation: 0,
									style: STYLE,
									body: { kind: "rect" },
								},
								{
									...{ id: "text" as ItemId, x: 30, y: 26, w: 80, h: 30, rotation: 0, style: STYLE },
									body: { kind: "text", text: "Glaze", size: 24 },
								},
							],
						},
						ctx,
					);
					const tool = "await tools.tung__comments__thread__";
					const page = `{ thing: "${one.thing}", comments: [
						{ on: { words: "cools for two days" }, text: "This leaves out who may open it. I would name one person." },
						{ on: { words: "nine euros in power & clay" }, text: "Is the clay in this? I would split the two." }] }`;
					const drawn = `{ thing: "${two.thing}", comments: [{ on: { shape: "box" }, text: "Drying comes before this and is missing." }] }`;
					const code = `const none = ${tool}read({ thing: "${one.thing}" });
						const refused = ${tool}comment({ thing: "${one.thing}", comments: [{ on: { words: "cools" }, text: "x" }, { on: { words: "cools for ten days" }, text: "y" }] }).then(() => "", String);
						const made = [${tool}comment(${page}), ${tool}comment(${drawn})];
						const [slip] = ${tool}comment({ thing: "${one.thing}", comments: [{ on: { words: "Kiln plan" }, text: "Wrong" }] });
						${tool}take_back({ thread: slip });
						return JSON.stringify({ none, refused, made, now: ${tool}read({ thing: "${one.thing}" }) });`;
					const provider = await testModelProvider(
						server(),
						{
							workspace: pi,
							by,
							script: [callAnswer("codemode", { code }), "I left 3 comments.", "Then I would name Anna."],
						} as never,
						ctx,
					);
					const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
					const { workspace } = await makeWorkspace(
						things,
						SessionWorkspace,
						{ workspace: pi, name: "Kiln", input, by },
						ctx,
					);
					return { pi, session: workspace, widget: one.thing, board: two.thing };
				}, context);
				function server() {
					return page.server;
				}
				await page.open(targetPath([pi, session], { kind: "thing", workspace: session, thing: widget }));
				await b.wait(`document.querySelector("[data-page-button=comment]") !== null`);
				await page.server.host.root(
					async (ctx) =>
						(await ctx.get(SessionControl, { session: sessionOf(session) })).send(
							{ text: "Review both", author: { ...by, name: "Tung" }, requestId: "r1" },
							ctx,
						),
					context,
				);
				// They come while the page is open.
				await b.wait(`document.querySelector("[data-page-button=comment]").innerText.trim() === "2"`);
				await press("[data-page-button=comment]");
				await b.wait(`document.querySelectorAll("[data-comments-place]").length === 2`);
				await shot("1-page");
				await press("[data-comments-place]");
				await b.wait(`document.querySelector("[data-comments-by=agent]") !== null`);
				assert.equal(
					await b.evaluate(`document.querySelector("[data-comments-quote]").innerText`),
					"cools for two days",
				);
				assert.match(
					await b.evaluate<string>(`document.querySelector("[data-comments-by=agent]").innerText`),
					/Pi[\s\S]*who may open it/,
				);
				// Answered, it goes on there.
				await b.wait(`document.querySelector("[data-comments-box]").innerText.includes("@pi")`);
				if (phone) {
					// Not while its sheet still slides in.
					await b.settled("[data-comments-box]");
					await b.click("[data-comments-box] [contenteditable=true]");
				}
				await b.call("Input.insertText", { text: "who, then?" });
				await b.wait(`document.querySelector("[data-comments-box]").innerText.includes("who, then?")`);
				await b.evaluate(`[...document.querySelectorAll("[data-comments-box] button")].at(-1).click()`);
				await b.wait(`document.querySelectorAll("[data-comments-by=agent]").length === 2`);
				await shot("2-answered");
				await page.open(targetPath([pi, session], { kind: "thing", workspace: session, thing: board }));
				await b.wait(`document.querySelector("[data-page-button=comment]")?.innerText.trim() === "1"`);
				await press("[data-page-button=comment]");
				await press("[data-comments-place]");
				await b.wait(`document.querySelector("[data-comments-quote]")?.innerText === "Glaze"`);
				await shot("3-board");
				// Words that aren't there were refused, and nothing of that call was kept.
				await page.open(targetPath([pi, session], { kind: "workspace", workspace: session }));
				await b.wait(`document.querySelector("[data-comments-in-chat]") !== null`);
				await shot("4-chat");
				assert.deepEqual(b.errors, []);
			} finally {
				await page.close(context);
			}
		});
	});
