// Where an agent's comment goes: it names words of a page or a document, or a shape or point of a board, and that is looked up in the thing as
// the server reads it, so that a comment on what isn't there is refused with what to do.
import { type Ctx, invalid, type PiRoamPrincipal, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { BoardKind, type Item } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import type { AgentPlace, Anchor } from "./contract.ts";
import { itemAt, spotAt } from "./on-board.ts";

type Server = Ctx<PiRoamPrincipal>;
type At = { readonly workspace: WorkspaceId; readonly thing: ThingId; readonly kind: string };
type Find = (place: AgentPlace) => Anchor;

/** What finds the places of the thing at `at`, read once for all of them. */
export async function finderOf({ workspace, thing, kind }: At, ctx: Server): Promise<Find> {
	if (kind === BoardKind.name) {
		const board = await ctx.get(BoardKind.contract, { workspace, thing });
		return onBoard((await board.readItems?.({}, ctx))?.items ?? []);
	}
	if (kind === WidgetKind.name) {
		const widget = await ctx.get(WidgetKind.contract, { workspace, thing });
		const html = (await widget.readVersion?.({}, ctx))?.html ?? "";
		// What a page's script writes stands in the script: its words count too, after the page's own.
		const written = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(([, code = ""]) => code);
		return inWords(wordsOfHtml(html), wordsOfHtml(written.join("\n")));
	}
	if (kind === DocumentKind.name) {
		const document = await ctx.get(DocumentKind.contract, { workspace, thing });
		return inWords(wordsOfMarkdown((await document.readText?.({}, ctx))?.markdown ?? ""));
	}
	throw invalid("args", "comments: only a widget, a document or a board takes comments");
}

const NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const wordsOfHtml = (html: string): string =>
	html
		.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
		.replace(/<[^>]*>/g, "")
		.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, number?: string, name?: string) => {
			if (name !== undefined) return NAMED[name.toLowerCase()] ?? all;
			const code = hex === undefined ? Number(number) : Number.parseInt(hex, 16);
			return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
		});
const wordsOfMarkdown = (markdown: string): string => markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");

/** As the page's own eyes compare them (`probe.ts`): without white space, and without Markdown's marks. */
const bare = (text: string): string => text.replace(/\s+/g, "");
const unmarked = (text: string): string => bare(text).replace(/[*_`~#>|\\]/g, "");
const AROUND = 60;

export function inWords(source: string, written = ""): Find {
	const all = unmarked(source);
	const inScript = unmarked(written);
	return ({ words, after = "" }) => {
		if (words === undefined) throw invalid("args", "comments: a page or a document takes `words`");
		const quote = unmarked(words);
		const lead = unmarked(after);
		const at = lead === "" ? all.indexOf(quote) : all.indexOf(lead + quote) + lead.length;
		const found = quote !== "" && (lead === "" ? at >= 0 : at >= lead.length);
		if (!found && (quote === "" || !inScript.includes(quote)))
			throw invalid(
				"args",
				`comments: these words are not there, copy them exactly as they are read: "${words.slice(0, 80)}"`,
			);
		return {
			kind: "words",
			quote: words.replace(/\s+/g, " ").trim(),
			before: found ? all.slice(Math.max(0, at - AROUND), at) : lead.slice(-AROUND),
			after: found ? all.slice(at + quote.length, at + quote.length + AROUND) : "",
			section: "",
			tag: "",
			path: "",
		};
	};
}

/** How the board's view draws each kind (`title.ts` names them by it). */
const TAGS = { rect: "rect", ellipse: "ellipse", pencil: "path", line: "g", text: "foreignObject" } as const;

export function onBoard(items: readonly Item[]): Find {
	const texts = items.flatMap((one) => (one.body.kind === "text" ? [{ ...one, text: one.body.text }] : []));
	return ({ shape, spot }) => {
		if (spot !== undefined) return spotAt(spot.x, spot.y);
		const item = items.find(({ id }) => id === shape);
		if (item === undefined)
			throw invalid(
				"args",
				`comments: a board takes \`shape\`, an id from its items, or \`spot\`; no shape "${shape ?? ""}"`,
			);
		const { x, y, w, h, body } = item;
		const inside = texts.filter((one) => {
			const [mx, my] = [one.x + one.w / 2, one.y + one.h / 2];
			return mx >= x && mx <= x + w && my >= y && my <= y + h;
		});
		const named =
			body.kind === "text" ? body.text : body.kind === "line" ? "" : inside.map(({ text }) => text).join(" ");
		return itemAt(item.id, TAGS[body.kind], named.replace(/\s+/g, " ").trim().slice(0, 600));
	};
}
