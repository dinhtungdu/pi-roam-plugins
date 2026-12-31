// The probe in a widget's frame: put there by the bridge Pi gives every widget, which runs what this page posts to it. It speaks to
// this page alone, and this page hears only the frame it asked.
import { type Probe, probe, type Seen, type Told } from "./probe.ts";

/** The bridge's channel (`BRIDGE_CHANNEL` in Pi's `plugins/html-widgets/own.ts`). */
const BRIDGE = "pi.html-widgets";
const OURS = "tung.comments";

/** Where the page stands before `</body>` was read: the bridge listens from the first line on. */
const code = () => `const start=()=>{
	const old=globalThis.__comments;if(old){old.again();return}
	const __name=(f)=>f;
	const say=(seen)=>parent.postMessage({channel:${JSON.stringify(OURS)},seen},"*");
	const p=(${probe.toString()})(document.documentElement,say);
	globalThis.__comments={again:()=>say({kind:"ready"})};
	addEventListener("message",(e)=>{if(e.source===parent&&e.data&&e.data.channel===${JSON.stringify(OURS)})p.tell(e.data.told)});
	/* A key pressed here never reaches the page around it. */
	addEventListener("keydown",(e)=>{if(e.key==="Escape"&&!e.defaultPrevented)say({kind:"escape"})});
	say({kind:"ready"});
};
if(document.readyState==="loading")addEventListener("DOMContentLoaded",start,{once:true});else start();`;

/** The probe in `frame`; `ready` each time a page in it listens, also the next version's. */
export function frameProbe(
	frame: () => HTMLIFrameElement | null,
	say: (seen: Seen) => void,
	ready: () => void,
	onEscape: () => void,
): Probe {
	const post = (message: unknown) => frame()?.contentWindow?.postMessage(message, "*");
	const install = () => post({ channel: BRIDGE, kind: "run", id: `comments-${crypto.randomUUID()}`, code: code() });
	const heard = ({ source, data }: MessageEvent) => {
		if (source === null || source !== frame()?.contentWindow) return;
		const message = data as {
			channel?: unknown;
			kind?: unknown;
			seen?: Seen | { kind: "ready" } | { kind: "escape" };
		} | null;
		if (message?.channel === BRIDGE && message.kind === "ready") return install();
		if (message?.channel !== OURS || message.seen === undefined) return;
		if (message.seen.kind === "ready") ready();
		else if (message.seen.kind === "escape") onEscape();
		else say(message.seen);
	};
	window.addEventListener("message", heard);
	install();
	return {
		tell: (told: Told) => post({ channel: OURS, told }),
		stop: () => {
			post({ channel: OURS, told: { kind: "set", on: false, places: [] } satisfies Told });
			window.removeEventListener("message", heard);
		},
	};
}
