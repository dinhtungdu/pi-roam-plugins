// Alfred as the person meets him, beside our other plugins: called from a session with words selected, asked something, and
// writing into that session under his own name. A desktop and a phone. Skipped without PI_ROAM_BROWSER_TESTS=1 and
// CHROMIUM_BIN; ALFRED_SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";

import { MyAssistants } from "../contract.ts";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
// Not Replies: it asks the same model, and would take an answer of the script.
const BESIDE = ["../../studio/", "../../notify/", "../../coordinator/", "../../tutor/"];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("Alfred", { concurrency: 3 }, () => {
	for (const [name, viewport, others] of [
		["desktop", DESKTOP, BESIDE],
		["phone", PHONE, BESIDE],
		["alone", DESKTOP, []],
	] as const)
		it(`is a press away: ${name}`, { skip: BROWSER_SKIP, timeout: 60_000 }, async () => {
			const page = await openPage(
				{
					plugins: [at("../"), ...others.map(at), TEST_MODEL_PROVIDER],
					as: owner,
					viewport,
					colorScheme: name === "phone" ? "dark" : "light",
				},
				context,
			);
			const { browser, server } = page;
			const shot = async (what: string) => {
				if (process.env.ALFRED_SHOTS === undefined) return;
				await pause(700);
				await browser.screenshot(join(process.env.ALFRED_SHOTS, `${name}-${what}.png`));
			};
			try {
				const by = { kind: "person", person: page.as.person } as const;
				const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
				const model = async (called: string, script: readonly string[]) => ({
					provider: await testModelProvider(server, { workspace: pi, by: page.as, name: called, script }, context),
					model: ids.model("faux-1"),
					thinking: "off" as const,
				});
				const shops = await model("Shop", ["The door is painted **deep blue** now, and the sign is back."]);
				const shop = await server.host.root(async (ctx) => {
					const input = { workspace: pi, name: "The shop", input: { model: shops }, by };
					return (await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, input, ctx)).workspace;
				}, context);
				const tell = `return await tools.tung__assistants__sessions__hand_over({ session: "${shop}", message: "Tung would like the sign in the same blue as the door." });`;
				const his = await model("His", [
					"Deep blue, as of this morning. The sign is back up too.",
					callAnswer("codemode", { code: tell }),
					callAnswer("bash", { command: "sleep 6" }),
					"Done: The shop knows. They paint the **sign** this afternoon, and I had them keep the old one for you.",
				]);
				const defaults = await until(
					(await server.host.get(OneThing, { kind: SessionDefaultsKind.name }, context)).thing,
					(id) => id !== "",
					within("Pi's defaults", context),
				);
				await (await server.client(page.as, context)).root(async (ctx) => {
					const thing = ids.thing(defaults, SessionDefaultsKind);
					const ref = await ctx.get(SessionDefaultsKind.contract, { workspace: pi, thing });
					await withTicks(ref, "edit")!.setFields({ model: his }, ctx);
				}, context);

				await page.open(`/at/w/${shop}?app=${CodingApp}`);
				const shopBox = "[data-coding-session] [data-message]";
				await browser.wait(`document.querySelector('${shopBox}, [data-studio-chat]') !== null`);
				if (
					name === "phone" &&
					(await browser.evaluate(`document.querySelector("[data-studio-chat='rest']") !== null`))
				)
					await browser.evaluate(`document.querySelector("${shopBox}").focus()`);
				await browser.type(shopBox, "How is the front?");
				await browser.click("[data-coding-session] [data-composer-send]");
				await browser.wait(`document.body.textContent.includes("deep blue")`);
				await browser.wait(`document.querySelector("[data-assistant]") !== null`);
				await shot("1-page");
				await browser.click("[data-assistant]");
				const box = "[data-assistant-panel] [data-message]";
				/** On a desktop he is just written to: his box is a small row until the first letter, and again once that is sent. */
				const write = async (text: string) => {
					if (name !== "desktop") return browser.type(box, text);
					const is = (how: string) =>
						browser.wait(`document.querySelector("[data-assistant-panel] [data-studio-chat='${how}']") !== null`);
					await is("rest");
					await browser.wait(`document.activeElement === document.querySelector("${box}")`);
					await browser.call("Input.insertText", { text });
					await is("open");
				};
				/** Closes it by a press on `by`, and sees where it goes. */
				const into = async (by: string) => {
					const him = await browser.evaluate<{ top: number; bottom: number; left: number; right: number }>(
						`document.querySelector("[data-assistant]").getBoundingClientRect().toJSON()`,
					);
					const goes = await browser.evaluate<number[][]>(`new Promise((done) => {
						const [seen, panel] = [[], document.querySelector("[data-assistant-panel]")];
						const begun = performance.now();
						const look = () => {
							if (!panel.isConnected || !panel.checkVisibility()) return done(seen);
							const { left, right, top, bottom, width } = panel.getBoundingClientRect();
							seen.push([performance.now() - begun, width, (left + right) / 2, (top + bottom) / 2]);
							requestAnimationFrame(look);
						};
						document.querySelector("${by}").click();
						look();
					})`);
					// It goes back into him: ever smaller, to an icon's size, where he stands.
					const [, wide = 0, x = 0, y = 0] = goes.at(-1) ?? [];
					const middle = { x: (him.left + him.right) / 2, y: (him.top + him.bottom) / 2 };
					assert.ok(
						goes.filter(([, w = 0]) => w < 340 && w > 60).length > 1,
						`it is seen to: ${goes.map(([, w]) => w)}`,
					);
					assert.ok(wide < 60, `as small as he is: ${wide}`);
					assert.ok(Math.hypot(x - middle.x, y - middle.y) < 40, `into him: ${x}, ${y}`);
				};
				await browser.wait(`document.querySelector("${box}") !== null`);
				await shot("2-called");
				if (name !== "phone")
					await browser.wait(`document.activeElement?.closest("[data-assistant-panel]") !== null`);
				else await browser.evaluate(`document.querySelector("${box}").focus()`);
				await write("What colour is it?");
				await shot("2b-written");
				await browser.click("[data-assistant-panel] [data-composer-send]");
				await browser.wait(
					`document.querySelector("[data-assistant-panel]").textContent.includes("as of this morning")`,
				);
				await shot("3-answered");
				if (name !== "phone") {
					// Called again and again, from the page's own box too, he is ready to be written to, and leaves the page its room.
					for (let time = 0; time < 3; time++) {
						await into("[data-assistant-close]");
						await browser.click(shopBox);
						await browser.click("[data-assistant]");
						await browser.wait(`document.querySelector("${box}") !== null`);
						await browser.wait(`document.activeElement === document.querySelector("${box}")`);
						// Something on the page takes it, as a page that comes in late does.
						await browser.evaluate(`document.querySelector("${shopBox}").focus()`);
						await pause(700);
						assert.ok(
							await browser.evaluate(`document.activeElement === document.querySelector("${box}")`),
							"still",
						);
					}
					const { top, bottom } = await browser.evaluate<{ top: number; bottom: number }>(
						`document.querySelector("[data-assistant-panel]").getBoundingClientRect().toJSON()`,
					);
					assert.ok(bottom - top <= 600, `short: ${bottom - top}`);
				}
				if (name === "phone") {
					// Out of him, and clear of the bar he stands in, which is still in use.
					const box_ = (of: string) =>
						browser.evaluate<{ top: number; bottom: number; left: number; right: number }>(
							`document.querySelector("${of}").getBoundingClientRect().toJSON()`,
						);
					const [panel, him, dock] = [
						await box_("[data-assistant-panel]"),
						await box_("[data-assistant]"),
						await box_("[data-studio-dock]"),
					];
					assert.ok(panel.bottom <= dock.top && dock.top - panel.bottom < 16, "over the bar");
					assert.ok(him.top >= dock.top - 1 && him.right <= 390, "in the bar");
					assert.ok(panel.top > 100, "the page is still seen");
					assert.equal(
						await browser.evaluate(`document.querySelector("[data-assistant] [data-assistant-face]") !== null`),
						true,
						"his face in the bar",
					);
					const colour = (of: string) =>
						browser.evaluate<string>(`getComputedStyle(document.querySelector("${of}")).color`);
					assert.equal(await colour("[data-assistant]"), await colour("[data-studio-dock] a[aria-current]"));
					const under = await browser.evaluate(
						`document.elementFromPoint(${dock.left + 100}, ${dock.top + 23}).closest("[data-studio-dock]") !== null`,
					);
					assert.ok(under, "the bar can be pressed");
					// A keyboard over the page leaves 400 of it, and the page is pushed up by 60.
					await browser.evaluate(
						`(() => { const v = visualViewport; window.tall = v.height; Object.defineProperties(v, { height: { configurable: true, get: () => window.typing ? 400 : window.tall }, offsetTop: { configurable: true, get: () => window.typing ? 60 : 0 } }); window.typing = true; v.dispatchEvent(new Event("resize")); })()`,
					);
					await pause(400);
					const typing = await box_("[data-assistant-panel]");
					assert.deepEqual([typing.top, typing.bottom], [68, 452], "between the edges of what is seen");
					await browser.evaluate(`window.typing = false; visualViewport.dispatchEvent(new Event("resize"))`);
					await pause(700);
					assert.ok(
						Math.abs((await box_("[data-assistant-panel]")).bottom - panel.bottom) < 1,
						"back where it was",
					);
					// Beside it, and by him.
					const gone = `document.querySelector("[data-assistant-panel]")?.checkVisibility() !== true`;
					await into(`[data-assistant-veil]`);
					await browser.wait(gone);
					await browser.click("[data-assistant]");
					await browser.wait(`document.querySelector("${box}") !== null`);
					await browser.click("[data-assistant]");
					await browser.wait(gone);
					await browser.click("[data-assistant]");
					await browser.wait(`document.querySelector("${box}") !== null`);
					await pause(500);
				}
				if (name === "phone") await browser.evaluate(`document.querySelector("${box}").focus()`);
				await write("Have the sign match.");
				await browser.click("[data-assistant-panel] [data-composer-send]");
				// Left at once, while he is at it.
				await browser.wait(
					`document.querySelector("[data-assistant-panel] [data-assistant-does='working']") !== null`,
				);
				if (name === "phone") await browser.evaluate("history.back()");
				else await into("[data-assistant-close]");
				await browser.wait(`document.querySelector("[data-assistant-panel]")?.checkVisibility() !== true`);
				// He goes on by himself: what he says comes out of his face in the bar.
				if (name !== "phone") {
					await browser.wait(
						`document.querySelector("[data-assistant-calls]")?.textContent.includes("The shop knows") === true`,
					);
					if (others.length > 0)
						assert.ok(
							await browser.evaluate(`document.querySelector("[data-studio-needs]") === null`),
							"he says it once",
						);
					await shot("4b-has-it");
				} else {
					await browser.wait(
						`document.querySelector("[data-assistant-calls]")?.textContent.includes("The shop knows") === true`,
					);
					const seen = await browser.evaluate(
						`(() => { const b = document.querySelector("[data-assistant-calls]").getBoundingClientRect(); return document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)?.closest("[data-assistant-calls]") !== null; })()`,
					);
					assert.ok(seen, "his bubble is over the page");
					await shot("4b-has-it");
					await browser.click("[data-coding-rail-open]");
					await browser.wait(`document.querySelector("[data-assistant-calls]") === null`);
					await shot("4c-list");
					await browser.evaluate("history.back()");
				}
				const said = `[...document.querySelectorAll("[data-coding-session] [data-transcript-sender='agent']")].at(-1)`;
				await browser.wait(`${said}?.textContent.includes("Alfred") === true`);
				if (others.length > 0)
					assert.ok(
						await browser.evaluate(`${said}.querySelector("[data-assistant-face]") !== null`),
						"his own face",
					);
				await shot("4-in-the-shop");
				assert.deepEqual(await browser.evaluate(`document.documentElement.scrollWidth > innerWidth`), false);
				await browser.click("[data-assistant]");
				await browser.wait(`document.querySelector("[data-assistant-memory]") !== null`);
				await pause(500);
				await browser.click("[data-assistant-memory]");
				await browser.wait(
					`document.querySelector("[data-assistant-panel]")?.checkVisibility() !== true && [...document.querySelectorAll("textarea, [contenteditable], main")].some((each) => (each.value ?? each.textContent).includes("Nothing yet."))`,
				);
				await shot("6-memory");
				if (others.length > 0) {
					await page.open("/");
					await pause(1_500);
					await shot("5-home");
					// On his own page, nothing puts him away; a session beside him still can be.
					const acts = async (session: string) => {
						await page.open(`/at/w/${session}?app=${CodingApp}`);
						const press = name === "phone" ? "[data-studio-title]" : "[data-studio-name-menu]";
						await browser.wait(`document.querySelector("${press}") !== null`);
						await browser.click(press);
						await browser.wait(
							`document.querySelector("[data-studio-act]:not([data-studio-act='more'])") !== null`,
						);
						await shot(session === shop ? "7-shops-acts" : "7-his-acts");
						return browser.evaluate<string[]>(
							`[...document.querySelectorAll("[data-studio-act]")].map((each) => each.dataset.studioAct)`,
						);
					};
					const session = await server.host.root(
						async (ctx) => (await ctx.get(MyAssistants, {})).call({ character: "alfred" }, ctx),
						context,
						{ principal: page.as },
					);
					assert.ok((await acts(shop)).includes("pi.coding.archive"));
					assert.deepEqual(
						(await acts(session.session)).filter((act) => act !== "more"),
						["tung.assistants.memory", "tung.assistants.permissions", "pi.coding.settings"],
					);
					await browser.click("[data-studio-act='tung.assistants.permissions']");
					const never = `document.querySelector("[data-assistant-may='write'] [data-assistant-say='never']")`;
					await browser.wait(`${never} !== null`);
					await shot("8-permissions");
					await browser.evaluate(`${never}.click()`);
					const may = () =>
						server.host.root(
							async (ctx) =>
								(
									await until(
										(
											await ctx.get(MyAssistants, {})
										).houses,
										(all) => all[0]?.may.write === "never",
										ctx,
									)
								)[0],
							context,
							{ principal: page.as },
						);
					assert.equal((await may())?.may.write, "never");
					await shot("9-never");
				}
			} catch (error) {
				await shot("failed");
				throw error;
			} finally {
				await page.close(context);
			}
		});
});
