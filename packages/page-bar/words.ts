// The words of a page as they stand on the screen: a document's are on this page, a widget's in its frame, asked of the bridge Pi gives
// every widget (`run` in Pi's `plugins/html-widgets/frame.ts`).
import type { Page } from "./page-tools.ts";

const BRIDGE = "pi.html-widgets";
const WAIT = 3_000;

export async function wordsIn({ kind, page }: Page): Promise<string> {
	const element = page();
	if (element === null) throw new Error("page-bar: no page there");
	// A board has its words in the texts drawn on it.
	if (!(element instanceof HTMLElement))
		return [...(element as Element).querySelectorAll("foreignObject")].map((one) => one.textContent).join("\n");
	if (kind === "text") return element.innerText.trim();
	const frame = (element as HTMLIFrameElement).contentWindow;
	const id = `page-bar-${crypto.randomUUID()}`;
	return new Promise((resolve, reject) => {
		const over = () => {
			window.removeEventListener("message", heard);
			clearTimeout(timer);
		};
		const heard = ({ source, data }: MessageEvent) => {
			const answer = data as {
				channel?: unknown;
				kind?: unknown;
				id?: unknown;
				ok?: unknown;
				json?: unknown;
			} | null;
			if (source !== frame || answer?.channel !== BRIDGE || answer.kind !== "answer" || answer.id !== id) return;
			over();
			const text: unknown =
				answer.ok === true && typeof answer.json === "string" ? JSON.parse(answer.json) : undefined;
			if (typeof text === "string") resolve(text);
			else reject(new Error("page-bar: the page didn't say its words"));
		};
		const timer = setTimeout(() => {
			over();
			reject(new Error("page-bar: the page didn't answer"));
		}, WAIT);
		window.addEventListener("message", heard);
		frame?.postMessage({ channel: BRIDGE, kind: "run", id, code: "return document.body.innerText.trim()" }, "*");
	});
}
