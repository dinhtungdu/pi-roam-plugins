// Scratch in a browser, as Tung uses it: add a text and a file, see both, take the file back, delete with Undo, and find
// it all again on a second device. Skipped without PI_ROAM_BROWSER_TESTS=1 and CHROMIUM_BIN; SCRATCH_SHOTS=<folder> keeps
// screenshots, SCRATCH_BESIDE=studio draws them with Studio on.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner, PHONE, type Viewport } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BESIDE = (process.env.SCRATCH_BESIDE ?? "")
	.split(",")
	.filter(Boolean)
	.map((name) => fileURLToPath(new URL(`../../${name}/`, import.meta.url)));
const APP = "/?app=tung.scratch.app";

/** A page expression: the button reading `text`, clicked. */
const press = (text: string) =>
	`(() => { const b = [...document.querySelectorAll("[data-tung-scratch] button")].find((b) => (b.textContent.trim() || b.ariaLabel) === ${JSON.stringify(text)} && !b.disabled); b?.click(); return b !== undefined; })()`;
const rows = `document.querySelectorAll("[data-tung-scratch-item]").length`;

for (const [name, viewport, scheme] of [
	["desktop", DESKTOP, "light"],
	["phone", PHONE, "dark"],
] as [string, Viewport, "light" | "dark"][])
	it(`adds, gives back and deletes, on a ${name}`, { skip: BROWSER_SKIP }, async () => {
		const page = await openPage(
			{ plugins: [ROOT, ...BESIDE], leaveOut: ["onboarding"], as: owner, viewport, colorScheme: scheme },
			context,
		);
		const { browser } = page;
		const shot = async (what: string) => {
			if (process.env.SCRATCH_SHOTS !== undefined)
				await browser.screenshot(join(process.env.SCRATCH_SHOTS, `${name}-${what}.png`));
		};
		try {
			await page.open(APP);
			await browser.wait(`document.querySelector("textarea") !== null`);
			// Its name: over the field on a desktop, in Pi's bar on a phone.
			await browser.wait(
				`[...document.querySelectorAll("h1, [data-title-bar] *")].some((e) => e.textContent.trim() === "Scratch")`,
			);
			await shot("empty");

			// Paste with the field empty adds what is copied at once: here as the Android app gives it, which refuses a call
			// taken off its object, as Android's own bridge does.
			await browser.evaluate(
				`window.PiRoamApp = { paste() { if (this !== window.PiRoamApp) throw new Error("detached"); return JSON.stringify({ text: "copied on the phone", files: [] }); } }`,
			);
			await browser.wait(press("Paste"));
			await browser.wait(`${rows} === 1`);
			assert.ok((await browser.evaluate<string>("document.body.textContent")).includes("copied on the phone"));
			await browser.evaluate("delete window.PiRoamApp");

			// A long prompt, typed or pasted into the field: the button says Add, and the item is there.
			const prompt = "You are a careful reviewer. ".repeat(12).trim();
			await browser.type("textarea", prompt);
			await browser.wait(press("Send"));
			await browser.wait(`${rows} === 2`);
			assert.equal(await browser.evaluate<string>(`document.querySelector("textarea").value`), "");

			// A password: hidden behind dots.
			await browser.wait(press("Password"));
			await browser.type("textarea", "hunter2");
			await browser.wait(press("Send"));
			await browser.wait(`${rows} === 3`);
			await browser.wait(`document.querySelector("textarea").value === ""`);
			assert.ok(!(await browser.evaluate<string>("document.body.textContent")).includes("hunter2"));

			// A file, as the picker and the phones send it; and its bytes back, signed in as the page.
			const sent = await browser.evaluate<number>(`(async () => {
				const token = sessionStorage.getItem("pi-roam.page-sign-in") ?? localStorage.getItem("pi.sign-in");
				const answer = await fetch("/x/tung.scratch/file?name=notes.txt&from=Mac", { method: "POST", body: "scratch bytes", headers: { Authorization: "Bearer " + token, "Content-Type": "text/plain" } });
				return answer.status;
			})()`);
			assert.equal(sent, 200);
			await browser.wait(`${rows} === 4`);
			const back = await browser.evaluate<string>(`(async () => {
				const token = sessionStorage.getItem("pi-roam.page-sign-in") ?? localStorage.getItem("pi.sign-in");
				const id = document.querySelector("[data-tung-scratch-item]").dataset.tungScratchItem;
				return (await fetch("/x/tung.scratch/file/" + id, { headers: { Authorization: "Bearer " + token } })).text();
			})()`);
			assert.equal(back, "scratch bytes");
			// Without a sign-in nobody gets it.
			const stranger = await browser.evaluate<number>(`(async () => {
				const id = document.querySelector("[data-tung-scratch-item]").dataset.tungScratchItem;
				return (await fetch("/x/tung.scratch/file/" + id, { credentials: "omit" })).status;
			})()`);
			assert.notEqual(stranger, 200);
			await shot("list");

			// "…" unfolds a row's acts; Delete hides it, Undo brings it back.
			await browser.click('[data-tung-scratch-item] [aria-label="More"]');
			await browser.wait(press("Delete"));
			await browser.wait(`${rows} === 3`);
			await shot("deleted");
			await browser.wait(press("Undo"));
			await browser.wait(`${rows} === 4`);

			// A text is edited in its row: "…", Edit, the words, Save.
			await browser.click('[data-tung-scratch-item]:last-child [aria-label="More"]');
			await browser.wait(press("Edit"));
			await browser.wait(`document.querySelector("[data-editing] textarea") === document.activeElement`);
			await browser.type("[data-editing] textarea", ", and edited");
			await shot("editing");
			await browser.wait(press("Save"));
			await browser.wait(`document.body.textContent.includes("copied on the phone, and edited")`);

			// Another device of his: the same list.
			await page.open(APP);
			await browser.wait(`${rows} === 4`);
			assert.ok((await browser.evaluate<string>("document.body.textContent")).includes("notes.txt"));

			// The field shows its focus on its box, never as a ring of its own inside it.
			await browser.evaluate(`document.querySelector("textarea").focus()`);
			const ring = await browser.evaluate<string>(
				`(() => { const s = getComputedStyle(document.querySelector("textarea")); return s.outlineStyle + " " + s.boxShadow; })()`,
			);
			assert.equal(ring, "none none");
			await shot("focused");
		} finally {
			await page.close(context);
		}
	});
