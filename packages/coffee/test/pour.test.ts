// A pour over at a scale, in a browser on a phone: a made-up scale writes its grams as Lita Bridge does, ten times a
// second; the cylinder fills to each pour's mark, the flow bar says when the pour is too fast, and the cup afterwards draws the
// recorded pour on its dial. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; COFFEE_SHOTS=<folder> keeps screenshots.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, openPage, owner, PHONE } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// Never the real Lita Bridge folder.
const dir = mkdtempSync(join(tmpdir(), "coffee-lita-scale-"));
process.env.COFFEE_LITA_DIR = dir;
const APP = "/?app=tung.coffee.app";
const press = (text: string, nth = 0) =>
	`(() => { const b = [...document.querySelectorAll("[data-tung-coffee] button")].filter((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled)[${nth}]; b?.click(); return b !== undefined; })()`;
const pressLabel = (label: string) =>
	`(() => { const b = document.querySelector('[data-tung-coffee] button[aria-label=${JSON.stringify(label)}]'); b?.click(); return b !== null; })()`;
const typeInto = (label: string, value: string) =>
	`(() => { const l = [...document.querySelectorAll("[data-tung-coffee] label")].find((l) => l.textContent.trim().startsWith(${JSON.stringify(label)}) || l.textContent.trim().endsWith(${JSON.stringify(label)})); const i = l?.querySelector("input, textarea") ?? (l?.htmlFor ? document.getElementById(l.htmlFor) : l?.parentElement?.querySelector("input, textarea")); if (!i) return false; i.focus(); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event("input", { bubbles: true })); i.blur(); return true; })()`;
const says = (text: string) =>
	`document.querySelector("[data-tung-coffee]")?.textContent.includes(${JSON.stringify(text)})`;
const tapCompass = (x: number, y: number) =>
	`(() => { const s = document.querySelector('[data-tung-coffee] svg[data-picks]'); if (!s) return false; const r = s.getBoundingClientRect(); const k = 100 / 122 / 2 * r.width; const at = { clientX: r.left + r.width / 2 + ${x} * k, clientY: r.top + r.height / 2 - ${y} * k, pointerId: 1, buttons: 1, bubbles: true }; s.dispatchEvent(new PointerEvent("pointerdown", at)); s.dispatchEvent(new PointerEvent("pointerup", at)); return true; })()`;

/** The grams on the scale `t` seconds into the pour: the bloom poured too fast (8 g/s for 4), then the second pour at 6. */
const gramsAt = (t: number) => (t < 10 ? Math.min(45, 8 * t) : Math.min(100, 45 + 6 * Math.max(0, t - 10.5)));

it("guides a pour over from the scale and draws it on the cup, on a phone", { skip: BROWSER_SKIP }, async () => {
	let started: number | undefined;
	const scale = setInterval(() => {
		const t = started === undefined ? 0 : (Date.now() - started) / 1000;
		writeFileSync(
			join(dir, "scale.json"),
			JSON.stringify({ at: Date.now(), name: "LUNAR-TEST", weight: gramsAt(t) }),
		);
	}, 100);
	const page = await openPage(
		{ plugins: [ROOT], leaveOut: ["onboarding"], as: owner, viewport: PHONE, colorScheme: "light" },
		context,
	);
	const { browser } = page;
	const shot = async (what: string) => {
		if (process.env.COFFEE_SHOTS !== undefined)
			await browser.screenshot(join(process.env.COFFEE_SHOTS, `pour-${what}.png`));
	};
	try {
		await page.open(APP);
		await browser.wait(press("Add a bag"));
		await browser.wait(press("Add without a photo"));
		await browser.wait(typeInto("Name", "Corner Café Guji"));
		await browser.wait(press("Shelf"));
		await browser.wait(press("Recipes"));
		await browser.wait(press("New", 1));
		await browser.wait(says("New pour over recipe"));
		await browser.wait(typeInto("Name", "Quick 4:6"));
		await browser.wait(typeInto("dose g", "15"));
		await browser.wait(typeInto("water g", "250"));
		await browser.wait(typeInto("Pours", "0:00 45g 4g/s\n0:10 100g 6g/s\n0:20 150g 6g/s"));
		await browser.wait(press("Save recipe"));
		await browser.wait(press("Bar"));
		await browser.wait(press("Pour over"));
		await browser.wait(press("Start a pour over"));
		await browser.wait(says("Bloom to 45 g"));
		await browser.wait(says("LUNAR-TEST"));
		await shot("ready");
		await browser.wait(pressLabel("Start"));
		started = Date.now();
		await browser.wait(says("g of 45"));
		await browser.wait(says("slow down"));
		await browser.wait(
			`document.querySelector('[data-tung-coffee] svg[aria-label^="Flow "][aria-label*="range 3 to 5"]') !== null`,
		);
		await shot("slower");
		await browser.wait(says("until pour 2"));
		await shot("waiting");
		await browser.wait(`${says("g of 100")} && ${says("on plan")} && ${says("Pour 3 to 150 g")} && ${says("in 0:")}`);
		await shot("pouring");
		await browser.wait(says("Pour 3 to 150 g"));
		await browser.wait(pressLabel("Stop"));
		await browser.wait(press("Taste"));
		await browser.wait(tapCompass(0.1, 0.1));
		await browser.wait(press("Save cup"));
		await browser.wait(says("Once round is"));
		await browser.wait(
			`document.querySelector('[data-tung-coffee] svg[role="img"][aria-label*="grams in"]') !== null`,
		);
		await shot("cup");
	} finally {
		clearInterval(scale);
		await page.close(context);
	}
});
