// A page as a stranger gets it: in a sandbox of its own, and with a `pi` that keeps nothing, sends nothing and knows nobody, so a
// widget written for Pi still runs. Its state (people's comments and drafts are in it) stays in Pi.

/** Nothing of Pi's is its origin's (`sandbox` without `allow-same-origin`), as a widget's own frame has it. */
export const HEADERS: Readonly<Record<string, string>> = {
	"Content-Security-Policy": [
		"default-src 'none'",
		"script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https:",
		"style-src 'unsafe-inline' https:",
		"img-src data: blob: https:",
		"font-src data: https:",
		"media-src data: blob: https:",
		"connect-src https:",
		"worker-src blob:",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'",
		"sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox",
	].join("; "),
	"Referrer-Policy": "no-referrer",
	"X-Robots-Tag": "noindex, nofollow",
};

const SHIM = `<script>(()=>{const no=()=>Promise.reject(new Error("This is a public copy"));Object.defineProperty(globalThis,"pi",{value:Object.freeze({public:true,send:no,state:Object.freeze({value:{},pending:0,get:async()=>({}),change:no,watch:(f)=>{f({},{pending:0});return()=>{}}}),presence:Object.freeze({people:[],me:undefined,set:()=>{},watch:(f)=>{f([]);return()=>{}}})})})})();</script>`;

/** `html` with that `pi` before its own scripts, after a leading doctype. */
export function publicPage(html: string): string {
	const doctype = /^(?:\s|<!--[\s\S]*?-->)*<!doctype\s+html\b[^>]*>/i.exec(html)?.[0] ?? "";
	return doctype + SHIM + html.slice(doctype.length);
}
