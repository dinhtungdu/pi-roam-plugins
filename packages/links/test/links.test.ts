// A person turns a widget's public link on in its Share, a stranger opens it without a sign-in, and off it is gone. What is Pi's stays
// there: who may only look can't make one, and the page has neither the widget's state nor Pi's sign-in. LINKS_SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, targetPath } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SHOTS = process.env.LINKS_SHOTS;
const HTML = (words: string) =>
	`<!doctype html><title>Menu</title><h1>${words}</h1><p id="p"></p><script>pi.state.watch((s)=>{p.textContent="state "+JSON.stringify(s)+" public "+(pi.public===true)})</script>`;

for (const viewport of [PHONE, DESKTOP])
	describe(`a public link, on ${viewport === PHONE ? "a phone" : "a desktop"}`, { skip: BROWSER_SKIP }, () => {
		it("is turned on, opened by a stranger, follows the widget, and is gone once off", async () => {
			const page = await openPage({ plugins: [ROOT], as: owner, viewport }, context);
			const b = page.browser;
			const shot = async (name: string) => {
				if (SHOTS !== undefined)
					await b.screenshot(`${SHOTS}/${viewport === PHONE ? "phone" : "desktop"}-${name}.png`);
			};
			try {
				const { pi, thing } = await page.server.host.root(async (ctx) => {
					const things = await ctx.get(Things, {});
					const at = await things.pi({}, ctx);
					const by = { kind: "person", person: page.as.person } as const;
					const made = await makeThing(
						things,
						WidgetKind,
						{ workspace: at, name: "Menu", input: { html: HTML("One") }, by },
						ctx,
					);
					const widget = await ctx.get(WidgetKind.contract, { workspace: at, thing: made.thing });
					await widget.changeState?.({ ops: [["s", ["comment"], "secret words"]] }, ctx);
					return { pi: at, thing: made.thing };
				}, context);
				await page.open(`${targetPath([pi], { kind: "thing", workspace: pi, thing })}/settings`);
				await b.wait(`document.querySelector("[data-links-switch]") !== null`);
				await shot("off");
				await b.evaluate(`document.querySelector("[data-links-switch]").click()`);
				await b.wait(`document.querySelector("[data-links-copy]") !== null`);
				await shot("on");
				const url = await b.evaluate<string>(`document.querySelector("[data-links-copy]").dataset.linksCopy`);
				const first = await fetch(url);
				const text = await first.text();
				assert.equal(first.status, 200);
				assert.match(text, /<h1>One<\/h1>/);
				assert.doesNotMatch(text, /secret words/);
				assert.match(first.headers.get("content-security-policy") ?? "", /sandbox allow-scripts/);
				assert.doesNotMatch(first.headers.get("content-security-policy") ?? "", /allow-same-origin/);
				assert.equal(first.headers.get("set-cookie"), null);
				await page.server.host.root(async (ctx) => {
					await (await ctx.get(WidgetKind.contract, { workspace: pi, thing })).writeVersion?.(
						{ html: HTML("Two") },
						ctx,
					);
				}, context);
				assert.match(await (await fetch(url)).text(), /<h1>Two<\/h1>/);
				assert.equal((await fetch(`${url.slice(0, -1)}${url.endsWith("A") ? "B" : "A"}`)).status, 404);
				await b.evaluate(`document.querySelector("[data-links-switch]").click()`);
				await b.wait(`document.querySelector("[data-links-copy]") === null`);
				assert.equal((await fetch(url)).status, 404);
				await b.evaluate(`document.querySelector("[data-links-switch]").click()`);
				await b.wait(`document.querySelector("[data-links-copy]") !== null`);
				const again = await b.evaluate<string>(`document.querySelector("[data-links-copy]").dataset.linksCopy`);
				assert.notEqual(again, url, "an address given out once never works again");
				await b.evaluate("1");
				assert.deepEqual(b.errors, []);
			} finally {
				await page.close(context);
			}
		});
	});
