// A sketch: HTML the agent writes for one answer, drawn in a frame of its own inside the answer. The frame comes from
// the plugin's route, the same for everyone and holding nothing; the page posts the HTML into it as it is written, so
// it grows while it streams, and once more whole when it is done, when its scripts run. Sandboxed without
// `allow-same-origin`, it has an origin of its own: none of the Pi's sign-in, storage or data. What it says back
// (its height, a press to send, an error) the page checks before it believes it.
import { visualsPlugin } from "./plugin.ts";

/** The frame's address. */
export const SKETCH_PATH = visualsPlugin.route("sketch");

/** The `channel` of every message between the page and a sketch's frame. */
export const SKETCH_CHANNEL = "tung.visuals.sketch";

/** The first line of a sketch's block. */
export const SKETCH_START = "<!-- sketch -->";

/** A sketch is no taller than this; it scrolls inside. */
export const SKETCH_MAX_HEIGHT = 2400;

/** What one press may send. */
export const SKETCH_SEND_MAX = 4000;

/** The frame's CSP, as a widget's: inline code and https resources, nothing of the Pi's origin, no forms or popups. */
const CSP = [
	"default-src 'none'",
	"script-src 'unsafe-inline' 'unsafe-eval' https:",
	"style-src 'unsafe-inline' https:",
	"img-src data: blob: https:",
	"font-src data: https:",
	"media-src data: blob: https:",
	"connect-src https:",
	"frame-src 'none'",
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'none'",
	"sandbox allow-scripts",
].join("; ");

/** Who may frame it: the Pi's page, and the shell around it when there is one. */
export function sketchHeaders(framer: string | undefined): Readonly<Record<string, string>> {
	return framer === undefined
		? { "Content-Security-Policy": `${CSP}; frame-ancestors 'self'`, "X-Frame-Options": "SAMEORIGIN" }
		: { "Content-Security-Policy": `${CSP}; frame-ancestors 'self' ${framer}` };
}

/**
 * The plain look every sketch starts from: the theme's colours as short names, the theme's font, a phone's margins.
 * The tokens come from the page (`tokens`), so a sketch wears Pi's light or dark.
 */
const BASE = `*{box-sizing:border-box}html{color-scheme:var(--scheme,light)}body{margin:0;padding:2px;background:transparent;color:var(--ink);font:400 15px/1.45 var(--font,system-ui,sans-serif);-webkit-text-size-adjust:100%;overflow-x:hidden}svg{max-width:100%}img{max-width:100%}button{font:inherit;color:inherit;cursor:pointer}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;

/**
 * What runs in the sketch before its own code, in the frame and again in the whole sketch: `pi.send(text)` sends
 * `text` as the person's message, its height goes to the page as it changes, and its errors are reported.
 */
const RUNTIME = `(() => {
	const channel = ${JSON.stringify(SKETCH_CHANNEL)};
	const post = (message) => { try { parent.postMessage({ channel, ...message }, "*"); } catch {} };
	window.pi = Object.freeze({ send: (text) => { post({ kind: "send", text: String(text).slice(0, ${SKETCH_SEND_MAX}) }); return Promise.resolve(); } });
	let last = 0;
	const measure = () => { const h = Math.ceil(document.documentElement.scrollHeight); if (h !== last) { last = h; post({ kind: "height", height: h }); } };
	new ResizeObserver(measure).observe(document.documentElement);
	addEventListener("load", measure);
	addEventListener("error", (event) => post({ kind: "error", text: String(event.message || event.error).slice(0, 500) }));
	addEventListener("click", (event) => {
		const asked = event.target instanceof Element ? event.target.closest("[data-send]") : null;
		if (asked !== null) pi.send(asked.getAttribute("data-send") || asked.textContent.trim());
	});
	measure();
})();`;

/** The whole sketch as its own document: the base, the theme's tokens, the runtime, then the agent's HTML. */
export function wholeSketch(html: string, tokens: string): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{${tokens}}${BASE}</style><script>${RUNTIME}</script></head><body>${html}</body></html>`;
}

/**
 * The frame's page: the base and the runtime, listening to its parent. `grow` shows what is written so far, without
 * its scripts and the end of a tag still being written; `whole` replaces the document with the finished sketch
 * (`wholeSketch`), whose scripts then run.
 */
export const SKETCH_FRAME = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style id="tokens"></style><style>${BASE}</style><script>${RUNTIME}
(() => {
	const growing = (html) => {
		const open = html.lastIndexOf("<");
		const cut = open > html.lastIndexOf(">") ? html.slice(0, open) : html;
		return cut.replace(/<script\\b[\\s\\S]*?(<\\/script>|$)/gi, "");
	};
	addEventListener("message", (event) => {
		const data = event.data;
		if (event.source !== parent || data === null || typeof data !== "object" || data.channel !== ${JSON.stringify(SKETCH_CHANNEL)}) return;
		if (data.kind === "grow" && typeof data.html === "string") {
			document.getElementById("tokens").textContent = ":root{" + String(data.tokens || "") + "}";
			document.body.innerHTML = growing(data.html);
		}
		if (data.kind === "whole" && typeof data.document === "string") {
			document.open();
			document.write(data.document);
			document.close();
		}
	});
	parent.postMessage({ channel: ${JSON.stringify(SKETCH_CHANNEL)}, kind: "ready" }, "*");
})();
</script></head><body></body></html>`;
