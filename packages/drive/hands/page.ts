// A page as a person has it before them: what stands on it by role and name, and real presses, typing, keys and
// scrolling at what they call by its name. It reads the page and never sets anything in it.
import { writeFile } from "node:fs/promises";
import type { Any, Browser } from "./browser.ts";
import type { Size, Step, Theme } from "./shapes.ts";

type Node = {
	readonly id: string;
	readonly role: string;
	readonly name: string;
	readonly value: string;
	readonly states: readonly string[];
	readonly dom: number;
	readonly parent: Node | undefined;
	readonly below: Node[];
};
type Point = { readonly x: number; readonly y: number };
/** Where a finger or the mouse went, for the film. */
export type Touch = Point & { readonly at: number; readonly size: Size };

export const SIZES: Readonly<
	Record<Size, { readonly width: number; readonly height: number; readonly scale: number }>
> = {
	phone: { width: 390, height: 844, scale: 2 },
	desktop: { width: 1280, height: 860, scale: 1 },
};

/** How large the film's pictures are, for each of the page's pixels. */
const FILMED: Readonly<Record<Size, number>> = { phone: 1.5, desktop: 1 };

/** How long anything called by its name may take to be there and to hold still (ms). */
const PATIENCE = 6_000;
const PRESSED = new Set([
	"button",
	"link",
	"menuitem",
	"menuitemcheckbox",
	"menuitemradio",
	"tab",
	"checkbox",
	"radio",
	"switch",
	"option",
	"combobox",
	"treeitem",
	"DisclosureTriangle",
	"textbox",
	"searchbox",
	"slider",
	"spinbutton",
	"PopUpButton",
	"gridcell",
]);
const WRITTEN = new Set(["textbox", "searchbox", "combobox", "spinbutton"]);
const CHOSEN = new Set(["combobox", "PopUpButton", "listbox"]);
/** Roles that say nothing to a person. */
const SILENT = new Set([
	"generic",
	"none",
	"InlineTextBox",
	"RootWebArea",
	"paragraph",
	"LineBreak",
	"ListMarker",
	"Iframe",
]);
const STATES = ["checked", "pressed", "selected", "expanded", "disabled", "invalid", "focused"];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (text: string) => text.replace(/\s+/g, " ").trim();
const alike = (text: string) => plain(text).toLowerCase();
export const quote = (text: string) => `“${plain(text).length > 60 ? `${plain(text).slice(0, 59)}…` : plain(text)}”`;

/** Refused in words the agent can go on with. */
export class Unable extends Error {}

/** What Chrome calls a key, and the number old pages still read. */
const KEYS: Readonly<Record<string, readonly [code: string, number: number, text?: string]>> = {
	Enter: ["Enter", 13, "\r"],
	Tab: ["Tab", 9],
	Escape: ["Escape", 27],
	Backspace: ["Backspace", 8],
	Delete: ["Delete", 46],
	Space: ["Space", 32, " "],
	ArrowLeft: ["ArrowLeft", 37],
	ArrowUp: ["ArrowUp", 38],
	ArrowRight: ["ArrowRight", 39],
	ArrowDown: ["ArrowDown", 40],
	Home: ["Home", 36],
	End: ["End", 35],
	PageUp: ["PageUp", 33],
	PageDown: ["PageDown", 34],
};
const MODIFIERS: Readonly<Record<string, number>> = {
	Alt: 1,
	Option: 1,
	Control: 2,
	Ctrl: 2,
	Meta: 4,
	Cmd: 4,
	Command: 4,
	Shift: 8,
};

export class Page {
	readonly #browser: Browser;
	/** What was heard of since it was last asked. */
	readonly #under: string[] = [];
	readonly #opened: string[] = [];
	readonly #requests = new Map<string, { readonly words: string; readonly from: number }>();
	readonly #blocked: readonly string[];
	readonly #frames: (file: Buffer, at: number) => void;
	#session = "";
	#target = "";
	/** A question the page asks over itself, which holds everything else up. */
	#asked: { readonly words: string } | undefined;
	#hearAsked: (() => void) | undefined;
	#status = 0;
	#size: Size;
	#theme: Theme;
	touches: Touch[] = [];

	/** `blocked`: the ports of other programs. `frames` gets the film's pictures. */
	constructor(
		browser: Browser,
		size: Size,
		theme: Theme,
		blocked: readonly number[],
		frames: (file: Buffer, at: number) => void,
	) {
		this.#browser = browser;
		this.#size = size;
		this.#theme = theme;
		this.#blocked = blocked.flatMap((port) =>
			["http", "https", "ws", "wss"].flatMap((way) => [
				`${way}://localhost:${port}/*`,
				`${way}://127.0.0.1:${port}/*`,
			]),
		);
		this.#frames = frames;
		browser.on((method, params, session) => this.#heard(method, params, session));
	}

	async open(downloads: string): Promise<void> {
		await this.#browser.send("Target.setDiscoverTargets", { discover: true });
		await this.#browser.send("Browser.setDownloadBehavior", {
			behavior: "allow",
			downloadPath: downloads,
			eventsEnabled: true,
		});
		const { targetInfos } = await this.#browser.send("Target.getTargets");
		await this.#attach(targetInfos.find(({ type }: Any) => type === "page").targetId);
	}

	#send = (method: string, params: Any = {}) => this.#browser.send(method, params, this.#session);

	async #attach(target: string): Promise<void> {
		this.#target = target;
		const { sessionId } = await this.#browser.send("Target.attachToTarget", { targetId: target, flatten: true });
		this.#session = sessionId;
		this.#requests.clear();
		await Promise.all(
			["Page.enable", "Runtime.enable", "Network.enable", "DOM.enable"].map((each) => this.#send(each)),
		);
		await this.#send("Network.setBlockedURLs", { urls: this.#blocked });
		await this.show(this.#size);
	}

	#heard(method: string, params: Any, session: string): void {
		if (method === "Target.targetCreated") {
			const { targetInfo } = params;
			if (targetInfo.type === "page" && targetInfo.openerId !== undefined) this.#opened.push(targetInfo.targetId);
			return;
		}
		if (method === "Browser.downloadWillBegin") {
			this.#under.push(`saved a file: ${params.suggestedFilename}`);
			return;
		}
		if (session !== this.#session) return;
		if (method === "Page.screencastFrame") {
			this.#frames(Buffer.from(params.data, "base64"), Date.now());
			// It sends the next one only after this: about twelve a second.
			setTimeout(() => {
				void this.#send("Page.screencastFrameAck", { sessionId: params.sessionId }).catch(() => undefined);
			}, 70);
		} else if (method === "Page.javascriptDialogOpening") {
			this.#asked = { words: params.message };
			this.#hearAsked?.();
		} else if (method === "Page.javascriptDialogClosed") this.#asked = undefined;
		else if (method === "Runtime.exceptionThrown") {
			const { exception, text } = params.exceptionDetails;
			this.#under.push(`error in the page: ${String(exception?.description ?? text).split("\n")[0]}`);
		} else if (method === "Runtime.consoleAPICalled" && (params.type === "error" || params.type === "assert"))
			this.#under.push(
				`the page logged an error: ${params.args
					.map((one: Any) => one.value ?? one.description ?? "")
					.join(" ")
					.slice(0, 300)}`,
			);
		else if (method === "Network.requestWillBeSent") {
			const { requestId, request, type } = params;
			if (!/^https?:/.test(request.url)) return;
			const url = new URL(request.url);
			const here = /^(localhost|127\.0\.0\.1)$/.test(url.hostname);
			const words = `${request.method} ${here ? url.pathname + url.search : request.url}`;
			this.#requests.set(requestId, { words: type === "Document" ? `${words} (page)` : words, from: Date.now() });
		} else if (method === "Network.responseReceived") {
			const { requestId, type, response } = params;
			const one = this.#requests.get(requestId);
			if (type === "Document") this.#status = response.status;
			// What a page is made of is only worth a line when it is missing.
			if (one !== undefined && (["Document", "XHR", "Fetch"].includes(type) || response.status >= 400))
				this.#under.push(`${one.words} → ${response.status}`);
			if (type === "EventSource") this.#requests.delete(requestId);
		} else if (method === "Network.loadingFinished") this.#requests.delete(params.requestId);
		else if (method === "Network.loadingFailed") {
			const one = this.#requests.get(params.requestId);
			this.#requests.delete(params.requestId);
			if (one !== undefined && !params.canceled)
				this.#under.push(
					`${one.words} → ${/NAME_NOT_RESOLVED|BLOCKED/.test(params.errorText) || params.blockedReason ? "kept from it: outside of this run" : params.errorText}`,
				);
		}
	}

	/** What happened underneath since it was last asked. */
	under(): string[] {
		return this.#under.splice(0);
	}

	async show(size: Size, theme: Theme = this.#theme): Promise<void> {
		this.#size = size;
		const { width, height, scale } = SIZES[size];
		const phone = size === "phone";
		// Not filmed while it changes: pictures of between are of neither size.
		await this.#send("Page.stopScreencast").catch(() => undefined);
		await this.#send("Emulation.setDeviceMetricsOverride", {
			width,
			height,
			deviceScaleFactor: scale,
			mobile: phone,
			...(phone && { screenOrientation: { type: "portraitPrimary", angle: 0 } }),
		});
		await this.#send("Emulation.setTouchEmulationEnabled", { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
		await this.#send("Emulation.setFocusEmulationEnabled", { enabled: true });
		await this.light(theme);
		await pause(120);
		await this.#send("Page.startScreencast", {
			format: "jpeg",
			quality: 70,
			maxWidth: width * FILMED[size],
			maxHeight: height * FILMED[size],
		});
	}

	async light(theme: Theme): Promise<void> {
		this.#theme = theme;
		const phone = this.#size === "phone";
		await this.#send("Emulation.setEmulatedMedia", {
			features: [
				{ name: "prefers-color-scheme", value: theme },
				{ name: "hover", value: phone ? "none" : "hover" },
				{ name: "pointer", value: phone ? "coarse" : "fine" },
			],
		});
	}

	/** Its address and title, and how the server answered for it. */
	async where(): Promise<{ url: string; title: string; status: number }> {
		const { targetInfo } = await this.#browser.send("Target.getTargetInfo", { targetId: this.#target });
		return { url: targetInfo.url, title: targetInfo.title, status: this.#status };
	}

	async go(url: string): Promise<void> {
		this.#status = 0;
		if (url === "reload") await this.#send("Page.reload");
		else if (url === "back" || url === "forward") {
			const { currentIndex, entries } = await this.#send("Page.getNavigationHistory");
			const entry = entries[currentIndex + (url === "back" ? -1 : 1)];
			if (entry === undefined || entry.url === "about:blank") throw new Unable(`There is nothing to go ${url} to.`);
			await this.#send("Page.navigateToHistoryEntry", { entryId: entry.id });
		} else {
			const { errorText } = await this.#send("Page.navigate", { url });
			if (errorText !== undefined && errorText !== "net::ERR_ABORTED")
				throw new Unable(`The page can't be opened: ${errorText}.`);
		}
		await this.settled();
	}

	/** A page of ours in place of the app's, for what has none: a terminal, an answer. */
	async draw(html: string): Promise<void> {
		const { frameTree } = await this.#send("Page.getFrameTree");
		await this.#send("Page.setDocumentContent", { frameId: frameTree.frame.id, html });
	}

	/** Reads one value of the page, in a world of its own that the page's code doesn't see. */
	async #read(expression: string): Promise<Any> {
		const { frameTree } = await this.#send("Page.getFrameTree");
		const { executionContextId } = await this.#send("Page.createIsolatedWorld", { frameId: frameTree.frame.id });
		const { result } = await this.#send("Runtime.evaluate", { expression, contextId: executionContextId });
		return result.value;
	}

	/** Waits until the page holds still: nothing is fetched, nothing moves, its words stay the same. */
	async settled(most = 8_000): Promise<void> {
		const from = Date.now();
		let last = "";
		for (let same = 0; same < 3 && Date.now() - from < most; ) {
			await pause(90);
			if (this.#opened.length > 0) {
				const target = this.#opened.pop() as string;
				this.#opened.length = 0;
				this.#under.push("a new tab opened");
				await this.#attach(target);
			}
			if (this.#asked !== undefined) return;
			// What is answered over a long time, such as news as it comes, holds nothing up.
			const busy = [...this.#requests.values()].some(({ from: began }) => Date.now() - began < 3_000);
			const now = await this.#read(
				`document.readyState + location.href + (document.body?.innerText.length ?? 0) + "/" + document.querySelectorAll("*").length + "/" +
				document.getAnimations().filter((one) => one.playState === "running" && Number.isFinite(one.effect?.getComputedTiming().endTime)).length`,
			).catch(() => "");
			same = !busy && now === last && now.startsWith("complete") ? same + 1 : 0;
			last = now;
		}
	}

	async #nodes(): Promise<Node[]> {
		const { frameTree } = await this.#send("Page.getFrameTree");
		const all: Node[] = [];
		const of = async ({ frame, childFrames = [] }: Any): Promise<void> => {
			const { nodes } = await this.#send("Accessibility.getFullAXTree", { frameId: frame.id }).catch(() => ({
				nodes: [],
			}));
			const raw = new Map<string, Any>(nodes.map((node: Any) => [node.nodeId, node]));
			const walk = (id: string, parent: Node | undefined): void => {
				const node = raw.get(id);
				if (node === undefined) return;
				let here = parent;
				if (!node.ignored) {
					const states = new Map<string, Any>(
						(node.properties ?? []).map(({ name, value }: Any) => [name, value.value]),
					);
					here = {
						id: `${frame.id}:${id}`,
						role: node.role?.value ?? "",
						name: plain(String(node.name?.value ?? "")),
						value: plain(String(node.value?.value ?? "")),
						states: STATES.flatMap((name) => {
							const is = states.get(name);
							if (name === "expanded" && is === false) return ["closed"];
							if (name === "checked" && (is === "false" || is === false)) return ["not checked"];
							return is === undefined || is === false || is === "false" || is === ""
								? []
								: [is === "mixed" ? "partly" : name];
						}),
						dom: node.backendDOMNodeId ?? 0,
						parent,
						below: [],
					};
					parent?.below.push(here);
					all.push(here);
				}
				for (const child of node.childIds ?? []) walk(child, here);
			};
			const root = nodes.find((node: Any) => node.parentId === undefined);
			if (root !== undefined) walk(root.nodeId, undefined);
			for (const child of childFrames) await of(child);
		};
		await of(frameTree);
		return all;
	}

	/** What stands on it, a line for each thing: `button “Save” (disabled)`, or words alone. */
	async lines(): Promise<string[]> {
		if (this.#asked !== undefined) return [`question over the page ${quote(this.#asked.words)}`];
		const lines: string[] = [];
		const all = await this.#nodes();
		const called = new Set(
			all.filter(({ role }) => WRITTEN.has(role) || CHOSEN.has(role)).flatMap(({ name, value }) => [name, value]),
		);
		for (const { role, name, value, states, parent } of all) {
			if (SILENT.has(role) || role === "LabelText") continue;
			if (role === "StaticText") {
				// A field's label and what it holds are said with the field.
				if (called.has(name)) continue;
				// Words that are the name of what they stand in were said with it.
				let above = parent;
				while (above !== undefined && (SILENT.has(above.role) || above.name === "")) above = above.parent;
				if (name !== "" && !(above !== undefined && !SILENT.has(above.role) && above.name.includes(name)))
					lines.push(name);
				continue;
			}
			if (name === "" && value === "" && !PRESSED.has(role)) continue;
			const shown = states.filter((state) => state !== "focused");
			lines.push(
				[
					role === "PopUpButton" ? "choice" : role === "DisclosureTriangle" ? "fold" : role,
					name === "" ? "without a name" : quote(name),
					value === "" || value === name ? "" : `holds ${quote(value)}`,
					shown.length > 0 ? `(${shown.join(", ")})` : "",
				]
					.filter(Boolean)
					.join(" "),
			);
		}
		return lines;
	}

	/** The words on it, for whoever waits for some. */
	async words(): Promise<string> {
		return (await this.#nodes())
			.filter(({ role }) => role !== "InlineTextBox")
			.map(({ name, value }) => `${name} ${value}`)
			.join("\n");
	}

	/** The one thing called `name`, as `PATIENCE` allows for it to appear. */
	async #find(
		name: string,
		{ role, within, nth, roles }: { role?: string; within?: string; nth?: number; roles: ReadonlySet<string> },
	): Promise<Node> {
		const wanted = alike(name);
		const isRole = (node: Node) =>
			role === undefined ? roles.has(node.role) : node.role.toLowerCase() === role.toLowerCase();
		const from = Date.now();
		for (;;) {
			const all = await this.#nodes();
			const words =
				role === undefined && roles === PRESSED
					? all.filter(
							(node) =>
								node.role === "StaticText" ||
								node.role === "image" ||
								node.role === "img" ||
								node.role === "LabelText",
						)
					: [];
			const tests: ((text: string) => boolean)[] = [
				(text) => text === wanted,
				(text) => text.startsWith(wanted),
				(text) => text.includes(wanted),
			];
			let found: Node[] = [];
			for (const test of name === "" ? [() => true] : tests) {
				found = all.filter((node) => isRole(node) && test(alike(node.name)));
				if (found.length === 0) found = words.filter((node) => test(alike(node.name)));
				if (within !== undefined) found = nearest(found, alike(within));
				if (found.length > 0) break;
			}
			// One in another of the same name, such as a link in its list's row, is what is meant.
			found = found.filter((node) => !found.some((other) => other !== node && isAbove(node, other)));
			if (found.length > 1) {
				const shown = await Promise.all(found.map((node) => this.#box(node).then((box) => box !== undefined)));
				if (shown.includes(true)) found = found.filter((_, at) => shown[at]);
			}
			const one = nth === undefined ? (found.length === 1 ? found[0] : undefined) : found[nth - 1];
			if (one !== undefined) return one;
			if (Date.now() - from < (found.length > 1 ? 600 : PATIENCE)) {
				await pause(150);
				continue;
			}
			const called = name === "" ? `a ${role ?? "thing"} without a name` : quote(name);
			if (found.length > 1)
				throw new Unable(
					`${found.length} things are called ${called}: ${found
						.slice(0, 6)
						.map((node, at) => `${at + 1}. ${node.role} by ${quote(surroundings(node))}`)
						.join("; ")}. Say \`in\` with words that stand beside the one you mean, or \`nth\`.`,
				);
			const near = all
				.filter(isRole)
				.map((node) => node.name)
				.filter((text) => text !== "");
			throw new Unable(
				`Nothing here is called ${called}. ${near.length === 0 ? "There is nothing to press or write in." : `There is: ${[...new Set(near)].slice(0, 25).map(quote).join(", ")}.`}`,
			);
		}
	}

	async #box({ dom }: Node): Promise<{ x: number; y: number; width: number; height: number } | undefined> {
		const { quads = [] } = await this.#send("DOM.getContentQuads", { backendNodeId: dom }).catch(() => ({}));
		const quad = (quads as number[][]).find(
			(one) => Math.abs((one[2] ?? 0) - (one[0] ?? 0)) > 0.5 && Math.abs((one[5] ?? 0) - (one[1] ?? 0)) > 0.5,
		);
		if (quad === undefined) return undefined;
		const xs = quad.filter((_, at) => at % 2 === 0);
		const ys = quad.filter((_, at) => at % 2 === 1);
		const [x, y] = [Math.min(...xs), Math.min(...ys)];
		return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
	}

	/** Where to press `node`: in view, still, and with nothing over it. */
	async #spot(node: Node): Promise<Point> {
		await this.#send("DOM.scrollIntoViewIfNeeded", { backendNodeId: node.dom }).catch(() => undefined);
		const { width, height } = SIZES[this.#size];
		const from = Date.now();
		let last = "";
		let over = "";
		while (Date.now() - from < PATIENCE) {
			const box = await this.#box(node);
			const now = JSON.stringify(box);
			if (box !== undefined && now === last) {
				const x = (Math.max(0, box.x) + Math.min(width, box.x + box.width)) / 2;
				const y = (Math.max(0, box.y) + Math.min(height, box.y + box.height)) / 2;
				const hit = await this.#send("DOM.getNodeForLocation", { x: Math.round(x), y: Math.round(y) }).catch(
					() => undefined,
				);
				over =
					hit === undefined ? "the edge of the window" : await this.#over(node.dom, hit.backendNodeId, { x, y });
				if (over === "") return { x, y };
			}
			last = now;
			await pause(80);
		}
		throw new Unable(
			last === "undefined" || last === ""
				? `${quote(node.name)} can't be seen.`
				: `${quote(node.name)} can't be pressed: ${over === "" ? "it doesn't hold still" : `${over} lies over it`}.`,
		);
	}

	/** What lies over the node, `""`: nothing does. */
	async #over(dom: number, hit: number, { x, y }: Point): Promise<string> {
		if (dom === hit) return "";
		const { object } = await this.#send("DOM.resolveNode", { backendNodeId: dom, objectGroup: "hands" });
		const { object: other } = await this.#send("DOM.resolveNode", { backendNodeId: hit, objectGroup: "hands" });
		const { result } = await this.#send("Runtime.callFunctionOn", {
			objectId: object.objectId,
			arguments: [{ objectId: other.objectId }, { value: x }, { value: y }],
			returnByValue: true,
			functionDeclaration: `function (hit, x, y) {
				const own = this.nodeType === 1 ? this : this.parentElement;
				if (hit.nodeType === undefined || hit.parentNode === null) {
					// What a style draws before or after an element is that element's: the page can say whose.
					for (let view = own.ownerDocument.defaultView; view.frameElement; view = view.parent) {
						const { left, top } = view.frameElement.getBoundingClientRect();
						x -= left;
						y -= top;
					}
					hit = own.getRootNode().elementFromPoint(x, y) ?? hit;
				}
				for (let at = hit; at; at = at.parentNode ?? at.host) if (at === own) return "";
				if (hit.contains?.(own) && (this.nodeType !== 1 || hit.closest("label"))) return "";
				if (own.labels && [...own.labels].some((label) => label.contains(hit))) return "";
				return (hit.getAttribute?.("aria-label") || hit.textContent || hit.nodeName).trim().replace(/\\s+/g, " ").slice(0, 60);
			}`,
		});
		await this.#send("Runtime.releaseObjectGroup", { objectGroup: "hands" });
		return result.value === "" ? "" : quote(result.value ?? "something");
	}

	/** Does what may open a question over the page, which would hold its answer up. */
	async #unlessAsked(does: () => Promise<unknown>): Promise<void> {
		const asked = new Promise<void>((resolve) => {
			this.#hearAsked = resolve;
		});
		await Promise.race([does(), asked]);
		this.#hearAsked = undefined;
	}

	async #press({ x, y }: Point, hold: boolean): Promise<void> {
		this.touches.push({ x, y, at: Date.now(), size: this.#size });
		const held = () => pause(hold ? 750 : 60);
		await this.#unlessAsked(async () => {
			if (this.#size === "phone") {
				await this.#send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
				await held();
				await this.#send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
				return;
			}
			const at = { x, y, button: "left", clickCount: 1 };
			await this.#send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
			await pause(60);
			await this.#send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
			await held();
			await this.#send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
		});
	}

	/** Does one step at the page and answers it in words; `Unable` says why it could not. */
	async does(step: Step): Promise<string> {
		if (this.#asked !== undefined && !("answer" in step))
			throw new Unable(`The page asks ${quote(this.#asked.words)} first: answer it.`);
		if ("press" in step) {
			const { press, role, in: within, nth, hold = false } = step;
			const node = await this.#find(press, { role, within, nth, roles: PRESSED });
			if (node.states.includes("disabled"))
				throw new Unable(`${quote(node.name)} is switched off, so a press does nothing.`);
			await this.#press(await this.#spot(node), hold);
			await this.settled();
			return `${hold ? "held" : "pressed"} ${quote(node.name || press)}${within === undefined ? "" : ` by ${quote(within)}`}`;
		}
		if ("type" in step) {
			const { type, into, in: within, nth, instead = false } = step;
			let secret = false;
			if (into !== undefined) {
				const node = await this.#find(into, { within, nth, roles: WRITTEN });
				secret = await this.#isSecret(node);
				await this.#press(await this.#spot(node), false);
				if (instead) {
					await this.#key("a", process.platform === "darwin" ? 4 : 2, ["selectAll"]);
					await this.#key("Backspace", 0);
				}
			}
			await this.#type(type);
			await this.settled();
			return `typed ${secret ? "a made-up password" : quote(type)}${into === undefined ? "" : ` into ${quote(into)}`}`;
		}
		if ("keys" in step) {
			const parts = step.keys.length > 1 ? step.keys.split("+") : [step.keys];
			const key = parts.pop() ?? "";
			const modifiers = parts.reduce((sum, name) => sum | (MODIFIERS[name] ?? 0), 0);
			if (parts.some((name) => MODIFIERS[name] === undefined) || !(KEYS[key] !== undefined || [...key].length === 1))
				throw new Unable(
					`There is no key ${quote(step.keys)}. Say them as on a keyboard: Enter, Escape, ArrowDown, Shift+Tab, Meta+k.`,
				);
			await this.#unlessAsked(() => this.#key(key, modifiers));
			await this.settled();
			return `pressed the keys ${step.keys}`;
		}
		if ("choose" in step) return this.#choose(step.choose, step.from);
		if ("scroll" in step) return this.#scroll(step.scroll);
		if ("answer" in step) {
			if (this.#asked === undefined) throw new Unable("The page asks nothing.");
			const { answer } = step;
			await this.#send("Page.handleJavaScriptDialog", {
				accept: answer !== false,
				...(typeof answer === "string" && { promptText: answer }),
			});
			this.#asked = undefined;
			await this.settled();
			return `answered ${typeof answer === "string" ? quote(answer) : answer ? "yes" : "no"}`;
		}
		throw new Unable("That is nothing to do at a page.");
	}

	async #isSecret({ dom }: Node): Promise<boolean> {
		const { node } = await this.#send("DOM.describeNode", { backendNodeId: dom });
		const all: string[] = node.attributes ?? [];
		return all[all.indexOf("type") + 1] === "password" && all.includes("type");
	}

	async #type(text: string): Promise<void> {
		for (const char of text) {
			if (char === "\n") await this.#key("Enter", 0);
			else if (/^[\x20-\x7e]$/.test(char)) await this.#key(char, 0);
			else await this.#send("Input.insertText", { text: char });
			if (text.length < 80) await pause(18);
		}
	}

	async #key(key: string, modifiers: number, commands: readonly string[] = []): Promise<void> {
		const [code, number, text = ""] = KEYS[key] ?? [
			/[a-z]/i.test(key) ? `Key${key.toUpperCase()}` : /\d/.test(key) ? `Digit${key}` : "",
			key.toUpperCase().charCodeAt(0),
			key,
		];
		const typed = modifiers & ~8 ? "" : text;
		const event = {
			key: key === "Space" ? " " : key,
			code,
			windowsVirtualKeyCode: number,
			modifiers,
			...(commands.length > 0 && { commands }),
		};
		await this.#send("Input.dispatchKeyEvent", {
			type: typed === "" ? "rawKeyDown" : "keyDown",
			...event,
			...(typed !== "" && { text: typed }),
		});
		await this.#send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
	}

	/** Chooses in a list of the system's own, which a page can't draw: by the option's letters, as on a keyboard. */
	async #choose(option: string, from: string): Promise<string> {
		const node = await this.#find(from, { roles: CHOSEN });
		const { node: is } = await this.#send("DOM.describeNode", { backendNodeId: node.dom });
		if (is.nodeName !== "SELECT") {
			await this.#press(await this.#spot(node), false);
			await this.settled();
			await this.#press(await this.#spot(await this.#find(option, { role: "option", roles: PRESSED })), false);
			await this.settled();
			return `chose ${quote(option)} from ${quote(from)}`;
		}
		const spot = await this.#spot(node);
		this.touches.push({ ...spot, at: Date.now(), size: this.#size });
		await this.#send("DOM.focus", { backendNodeId: node.dom });
		for (const char of option) await this.#key(char, 0);
		await this.settled();
		const now = (await this.#nodes()).find(({ dom }) => dom === node.dom);
		if (now === undefined || !alike(now.value).startsWith(alike(option)))
			throw new Unable(`${quote(from)} has no ${quote(option)}: it holds ${quote(now?.value ?? "")}.`);
		return `chose ${quote(option)} from ${quote(from)}`;
	}

	async #scroll(where: string): Promise<string> {
		const { width, height } = SIZES[this.#size];
		const by = { down: 0.7, up: -0.7, bottom: 40, top: -40 }[where];
		if (by === undefined) {
			const node = await this.#find(where, {
				roles: new Set([...PRESSED, "heading", "StaticText", "img", "image"]),
			});
			await this.#send("DOM.scrollIntoViewIfNeeded", { backendNodeId: node.dom });
			await this.settled();
			return `scrolled to ${quote(node.name)}`;
		}
		await this.#send("Input.synthesizeScrollGesture", {
			x: width / 2,
			y: height / 2,
			yDistance: -Math.round(by * height),
			speed: Math.abs(by) > 1 ? 12_000 : 1_600,
			preventFling: true,
			gestureSourceType: this.#size === "phone" ? "touch" : "mouse",
		});
		await this.settled();
		return `scrolled ${where === "top" || where === "bottom" ? `to the ${where}` : where}`;
	}

	/** Saves how it looks now; `false`: it can't, as a question lies over it. */
	async picture(file: string): Promise<boolean> {
		if (this.#asked !== undefined) return false;
		const { data } = await this.#send("Page.captureScreenshot", { format: "jpeg", quality: 82 });
		await writeFile(file, Buffer.from(data, "base64"));
		// The browser may leave out the last of a change: how each step ended is in the film for certain, as large as
		// the film's other pictures.
		const { width, height, scale } = SIZES[this.#size];
		const clip = { x: 0, y: 0, width, height, scale: FILMED[this.#size] / scale };
		const small = await this.#send("Page.captureScreenshot", { format: "jpeg", quality: 70, clip });
		this.#frames(Buffer.from(small.data, "base64"), Date.now());
		return true;
	}
}

/** Of `found`, those closest to the words `wanted`: the smallest part of the page with both. */
function nearest(found: readonly Node[], wanted: string): Node[] {
	const far = found.map((node) => {
		let steps = 1;
		for (let at = node.parent; at !== undefined; at = at.parent, steps++)
			if (alike(wordsIn(at)).includes(wanted)) return steps;
		return Number.POSITIVE_INFINITY;
	});
	const least = Math.min(...far);
	return least === Number.POSITIVE_INFINITY ? [] : found.filter((_, at) => far[at] === least);
}
const wordsIn = (node: Node): string => [node.name, ...node.below.map(wordsIn)].join(" ");
const isAbove = (node: Node, other: Node): boolean => {
	for (let at = other.parent; at !== undefined; at = at.parent) if (at === node) return true;
	return false;
};
/** The words around a thing, to tell it from others of its name. */
function surroundings(node: Node): string {
	for (let at = node.parent; at !== undefined; at = at.parent) {
		const words = plain(wordsIn(at)).replace(node.name, "").trim();
		if (words !== "" && alike(words) !== alike(node.name)) return words;
	}
	return "the page";
}
