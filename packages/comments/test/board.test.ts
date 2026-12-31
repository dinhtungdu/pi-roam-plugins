// Comments on a board: on a shape, by its id, so it stays with it, and on an empty spot. While they are on nothing is drawn, and a drag
// moves the board. COMMENTS_SHOTS=<folder> keeps pictures, COMMENTS_WITH=<a plugin's folder> loads one beside it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BoardKind, type ItemId, type NewItem } from "@earendil-works/pi-roam/v1/canvas";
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

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.COMMENTS_SHOTS;
const WITH = process.env.COMMENTS_WITH;

const look = (color: NewItem["style"]["color"], fill: NewItem["style"]["fill"]) =>
	({ color, stroke: "medium", fill }) as const;
const item = (id: string, x: number, y: number, w: number, h: number, body: NewItem["body"], style: NewItem["style"]) =>
	({ id: id as ItemId, x, y, w, h, rotation: 0, body, style }) satisfies NewItem;
const COLORS = ["blue", "green", "orange", "red"] as const;
const ITEMS = ["Shape", "Dry", "Glaze", "Fire"].flatMap((text, i) => [
	// Not filled: inside it is the box all the same.
	item(`box${i}`, i * 190, 0, 130, 80, { kind: "rect" }, look(COLORS[i] ?? "ink", i === 1 ? "none" : "tint")),
	item(`text${i}`, i * 190 + 30, 26, 80, 30, { kind: "text", text, size: 24 }, look("ink", "none")),
	...(i < 3
		? [
				item(
					`line${i}`,
					i * 190 + 134,
					40,
					52,
					1,
					{ kind: "line", x1: 0, y1: 0, x2: 1, y2: 0, arrow: "end" },
					look("gray", "none"),
				),
			]
		: []),
]);

for (const viewport of [DESKTOP, PHONE])
	describe(`comments on a board, on ${viewport === PHONE ? "a phone" : "a desktop"}`, { skip: BROWSER_SKIP }, () => {
		it("stay with their shape", async () => {
			const phone = viewport === PHONE;
			const plugins = [at("../"), at("../../page-bar/"), TEST_MODEL_PROVIDER, ...(WITH === undefined ? [] : [WITH])];
			const page = await openPage({ plugins, as: owner, viewport }, context);
			const b = page.browser;
			const shot = async (name: string) => {
				if (SHOTS === undefined) return;
				await new Promise((done) => setTimeout(done, 500));
				await b.screenshot(`${SHOTS}/${phone ? "phone" : "desktop"}-board-${name}.png`);
			};
			const press = async (selector: string) => {
				await b.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
				await b.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
			};
			const mouse = (type: string, x: number, y: number, held = false) =>
				b.call("Input.dispatchMouseEvent", {
					...{ type, x, y, clickCount: 1 },
					...(type === "mouseMoved" && !held ? { button: "none" } : { button: "left", buttons: 1 }),
				});
			const touch = (type: string, ...points: readonly (readonly [number, number])[]) =>
				b.call("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
			const tap = async (x: number, y: number) => {
				if (phone) {
					await touch("touchStart", [x, y]);
					await touch("touchEnd");
				} else for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, x, y);
			};
			const quote = `document.querySelector("[data-comments-panel=new] [data-comments-quote]")?.innerText`;
			const box = (id: string) => b.box(`[data-item="${id}"]`);
			const close = async () => {
				await press("[data-comments-close]");
				await b.wait(`document.querySelector("[data-comments-panel]") === null`);
				// A sheet takes a moment to go, and what is under it to be pressed.
				await b.wait(`document.querySelector("[role=dialog]:not([hidden])") === null || ${!phone}`);
			};
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const { pi, session, thing } = await page.server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const pi = await things.pi({}, ctx);
					const provider = await testModelProvider(
						page.server,
						{ workspace: pi, by: page.as, script: ["Yes, for **two days**."] },
						ctx,
					);
					const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } } as const;
					const { workspace } = await makeWorkspace(
						things,
						SessionWorkspace,
						{ workspace: pi, name: "Kiln", input, by },
						ctx,
					);
					const { thing } = await makeThing(things, BoardKind, { workspace, name: "A bowl", input: {}, by }, ctx);
					await (await ctx.get(BoardKind.contract, { workspace, thing })).add?.({ items: ITEMS }, ctx);
					return { pi, session: workspace, thing };
				}, context);
				await page.open(targetPath([pi, session], { kind: "thing", workspace: session, thing }));
				await b.wait(`document.querySelector('[data-item="box2"]') !== null`);
				// One way to say something about it, and in sight also where the bar is longer than the screen.
				await b.wait(`document.querySelector("[data-page-button=comment]") !== null`);
				assert.equal(
					await b.evaluate(`getComputedStyle(document.querySelector("[data-canvas-send]")).display`),
					"none",
				);
				const icon = await b.box("[data-page-button=comment]");
				assert.ok(icon.x > 0 && icon.x + icon.width <= viewport.width, `${icon.x}`);
				const count = `document.querySelectorAll("[data-item]").length`;
				const items = await b.evaluate(count);
				await press("[data-page-button=comment]");

				// A box is called by the words in it, also one that is not filled.
				const dry = await box("box1");
				await tap(dry.x + dry.width * 0.9, dry.y + dry.height * 0.8);
				await b.wait(`${quote} === "Dry"`);
				await close();
				const glaze = await box("box2");
				await tap(glaze.x + 8, glaze.y + 8);
				await b.wait(`${quote} === "Glaze"`);
				await b.wait(`document.querySelector("[data-comments-box]")?.innerText.includes("@pi")`);
				if (phone) {
					// Not while its sheet still slides in.
					await b.settled("[data-comments-box]");
					await b.click("[data-comments-box] [contenteditable=true]");
				}
				await b.call("Input.insertText", { text: "does it cool first?" });
				await b.wait(`document.querySelector("[data-comments-box]").innerText.includes("does it cool first?")`);
				await b.evaluate(`[...document.querySelectorAll("[data-comments-box] button")].at(-1).click()`);
				await b.wait(`document.querySelector("[data-comments-by=agent]") !== null`);
				await shot("1-answered");
				await close();

				// It goes where its shape goes: moved by somebody, or with all of the board by a drag, which picks nothing.
				const from = async () => {
					const [pin, shape] = [await b.box("[data-comments-place]"), await box("box2")];
					return [Math.round(pin.x - shape.x - shape.width), Math.round(pin.y - shape.y)];
				};
				const held = await from();
				const before = await box("box2");
				await page.server.host.root(async (ctx) => {
					const board = await ctx.get(BoardKind.contract, { workspace: session, thing });
					await board.change?.({ changes: [{ item: "box2" as ItemId, y: 150 }] }, ctx);
				}, context);
				await b.wait(`document.querySelector('[data-item="box2"]').getBoundingClientRect().y > ${before.y + 20}`);
				await b.wait(
					`Math.abs(document.querySelector("[data-comments-place]").getBoundingClientRect().y - document.querySelector('[data-item="box2"]').getBoundingClientRect().y - ${held[1]}) < 2`,
				);
				const [x, y] = [before.x, before.y + 200];
				const first = await box("box0");
				if (phone) {
					await touch("touchStart", [x, y], [x + 60, y]);
					for (let step = 1; step <= 5; step++)
						await touch("touchMove", [x - step * 4, y + step * 8], [x + 60 + step * 4, y + step * 8]);
					await touch("touchEnd");
				} else {
					await mouse("mousePressed", x, y);
					for (let step = 1; step <= 5; step++) await mouse("mouseMoved", x, y + step * 8, true);
					await mouse("mouseReleased", x, y + 40);
				}
				await new Promise((done) => setTimeout(done, 300));
				const moved = await box("box0");
				assert.ok(
					phone ? moved.width > first.width * 1.3 : Math.abs(moved.y - first.y - 40) < 2,
					"the board moved",
				);
				assert.deepEqual(await from(), held);
				assert.equal(await b.evaluate(`document.querySelector("[data-comments-panel]")`), null);

				// An empty spot.
				const above = await box("box1");
				await tap(above.x + 30, above.y + above.height + 60);
				await b.wait(`${quote} === "A spot on the board"`);
				await shot("2-spot");
				await close();
				assert.equal(await b.evaluate(count), items, "nothing was drawn");

				// Erased, it says so in the list.
				await page.server.host.root(async (ctx) => {
					const board = await ctx.get(BoardKind.contract, { workspace: session, thing });
					await board.erase?.({ items: ["box2" as ItemId] }, ctx);
				}, context);
				await b.wait(`document.querySelector("[data-comments-place]") === null`);
				await press("[data-page-button=more]");
				await press("[data-page-more=all-comments]");
				await b.wait(`document.querySelector("[data-comments-row]")?.innerText.includes("Erased from the board")`);
				await shot("3-erased");
				await close();
				// Off again, the pen draws.
				await press("[data-page-button=comment]");
				const now = await b.evaluate<number>(count);
				const free = await box("box1");
				const low = free.y + free.height + 80;
				if (phone) {
					await touch("touchStart", [free.x + 20, low]);
					await touch("touchMove", [free.x + 60, low + 10]);
					await touch("touchEnd");
				} else {
					await mouse("mousePressed", free.x + 20, low);
					await mouse("mouseMoved", free.x + 60, low + 10, true);
					await mouse("mouseReleased", free.x + 60, low + 10);
				}
				await b.wait(`${count} === ${now + 1}`);
				assert.deepEqual(b.errors, []);
			} finally {
				await page.close(context);
			}
		});
	});
