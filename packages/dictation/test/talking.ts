// A chat to talk in, by a finger or a mouse, for the tests of voice mode.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const BESIDE = (process.env.DICTATION_BESIDE?.split(",") ?? []).filter((name) => name !== "");
const MIC = "[data-tung-dictate]";
const FIELD = "[data-composer-field] [data-message]";
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function chat(viewport: Viewport, signal: AbortSignal, beside: readonly string[] = BESIDE) {
	const page = await openPage(
		{
			plugins: [at("../"), ...beside.map((name) => at(`../../${name}/`)), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "light",
		},
		context,
	);
	let closed: Promise<unknown> | undefined;
	const close = () => {
		closed ??= page.close(context);
		return closed;
	};
	signal.addEventListener("abort", () => void close());
	const { browser, server } = page;
	const [session, other] = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const answer =
			"Được rồi. Tôi sẽ đổi tên cái nút, rồi chạy lại các bài kiểm tra ngay bây giờ. The tests are next.";
		const script = ["Vâng, tôi làm ngay.", answer, answer, "Fine.", "Fine."];
		const provider = await testModelProvider(server, { workspace: pi, by: page.as, script }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const by = { kind: "person", person: page.as.person } as const;
		const make = async (name: string) =>
			(await makeWorkspace(things, SessionWorkspace, { workspace: pi, name, input: { model }, by }, ctx)).workspace;
		return [await make("The settings"), await make("Another")] as const;
	}, context);
	await page.open(`/at/w/${session}?app=${CodingApp}`);
	const until = async (what: string) => {
		for (const end = Date.now() + 30_000; !(await browser.evaluate(what)); await rest(100))
			if (Date.now() > end) throw new Error(`it never came: ${what}`);
	};
	await until(`document.querySelector(${JSON.stringify(MIC)}) !== null`);
	await rest(1200);
	return {
		MIC,
		browser,
		/** By Coding's sidebar. */
		go: async (to: "first" | "other") => {
			const id = to === "first" ? session : other;
			await browser.evaluate(`document.querySelector('[data-coding-sidebar] a[href*="${id}"]').click()`);
			await until(`location.pathname.includes("${id}")`);
		},
		close,
		rest,
		until,
		/** A finger's or a mouse's, for so long. */
		press: async (selector: string, ms: number, meanwhile?: () => Promise<void>) => {
			const { x, y, width, height } = await browser.box(selector);
			const [middle, half] = [x + width / 2, y + height / 2];
			const mouse = (type: string) =>
				browser.call("Input.dispatchMouseEvent", { type, x: middle, y: half, button: "left", clickCount: 1 });
			const touch = (type: string, touchPoints: object[]) =>
				browser.call("Input.dispatchTouchEvent", { type, touchPoints });
			await (viewport === PHONE ? touch("touchStart", [{ x: middle, y: half }]) : mouse("mousePressed"));
			await rest(ms);
			await meanwhile?.();
			await (viewport === PHONE ? touch("touchEnd", []) : mouse("mouseReleased"));
		},
		/** Puts words into the message box as a person does, a phone's by its keyboard's sign. */
		write: async (text: string) => {
			const small = await browser.evaluate<boolean>(`document.querySelector('[data-studio-chat="rest"]') !== null`);
			await browser.click(small ? "[data-studio-write]" : FIELD);
			await browser.call("Input.insertText", { text });
			await until(`document.querySelector("[data-composer-send]") !== null`);
		},
		/** So many messages in the chat, or more, have these words. */
		said: (words: RegExp, times: number) =>
			until(
				`((document.querySelector("[data-transcript]")?.innerText ?? "").match(new RegExp(${JSON.stringify(words.source)}, "gi")) ?? []).length >= ${times}`,
			),
		shoot: async (name: string) => {
			if (process.env.DICTATION_SHOTS === undefined) return;
			for (const scheme of ["dark", "light"] as const) {
				await browser.colorScheme(scheme);
				await rest(250);
				await browser.screenshot(join(process.env.DICTATION_SHOTS, `${name}-${scheme}.png`));
			}
		},
	};
}
