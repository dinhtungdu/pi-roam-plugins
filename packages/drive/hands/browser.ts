// A browser of the run's own: found on the machine, never fetched; with a profile of its own, no window, and spoken to
// over a pipe, so that it ends with whoever began it, however that one ends.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const NO_BROWSER =
	"There is no Chromium or Chrome on this machine, so no page can be used and no picture taken. `npx playwright install chromium-headless-shell` puts one there (about 100 MB); ask the person first.";

/** The browsers Playwright keeps, newest first, then those installed as programs. */
export function browserOn(home: string): string | undefined {
	const kept = [join(home, "Library/Caches/ms-playwright"), join(home, ".cache/ms-playwright")].flatMap((folder) => {
		const names = existsSync(folder) ? readdirSync(folder) : [];
		return names
			.filter((name) => /^chromium(_headless_shell)?-\d+$/.test(name))
			.sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]) || b.length - a.length)
			.flatMap((name) => readdirSync(join(folder, name)).map((below) => join(folder, name, below)));
	});
	const inside = [
		"chrome-headless-shell",
		"headless_shell",
		"chrome",
		"Chromium.app/Contents/MacOS/Chromium",
		"Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
	];
	return [
		...kept.flatMap((folder) => inside.map((name) => join(folder, name))),
		"/Applications/Chromium.app/Contents/MacOS/Chromium",
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/usr/bin/chromium",
		"/usr/bin/chromium-browser",
		"/usr/bin/google-chrome",
	].find((path) => existsSync(path));
}

// biome-ignore lint/suspicious/noExplicitAny: the DevTools protocol's own answers, read where they are asked for
export type Any = any;
type Waiting = { readonly resolve: (value: Any) => void; readonly reject: (error: Error) => void };
type Hears = (method: string, params: Any, session: string) => void;

export class Browser {
	readonly #child: ChildProcess;
	readonly #waiting = new Map<number, Waiting>();
	readonly #hears = new Set<Hears>();
	#id = 0;
	closed = false;

	private constructor(child: ChildProcess) {
		this.#child = child;
		let rest = "";
		const from = child.stdio[4] as NodeJS.ReadableStream;
		from.setEncoding("utf8").on("data", (text: string) => {
			const all = (rest + text).split("\0");
			rest = all.pop() ?? "";
			for (const each of all) this.#received(JSON.parse(each));
		});
		child.stdio[3]?.on("error", () => undefined);
		child.on("exit", () => {
			this.closed = true;
			for (const { reject } of this.#waiting.values()) reject(new Error("The browser ended."));
			this.#waiting.clear();
		});
	}

	/** `folder` is its profile. It finds no address but this machine's own. */
	static start(
		program: string,
		folder: string,
		env: Readonly<Record<string, string>>,
		begun: (pid: number | undefined) => void,
	): Browser {
		const child = spawn(
			program,
			[
				"--headless=new",
				"--remote-debugging-pipe",
				`--user-data-dir=${folder}`,
				"--no-first-run",
				"--no-default-browser-check",
				"--disable-background-networking",
				"--disable-component-update",
				"--disable-sync",
				"--disable-features=Translate,MediaRouter,OptimizationHints",
				"--disable-popup-blocking",
				"--password-store=basic",
				"--use-mock-keychain",
				"--mute-audio",
				// A camera and a microphone made up, a beep each second, and let in without a question: never the machine's own.
				"--use-fake-device-for-media-stream",
				"--use-fake-ui-for-media-stream",
				"--hide-scrollbars",
				"--force-color-profile=srgb",
				"--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1",
				"about:blank",
			],
			{ stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: true, env: { ...env } },
		);
		child.on("error", () => undefined);
		begun(child.pid);
		return new Browser(child);
	}

	#received({ id, result, error, method, params, sessionId = "" }: Any): void {
		if (id === undefined) {
			for (const hears of this.#hears) hears(method, params, sessionId);
			return;
		}
		const waiting = this.#waiting.get(id);
		this.#waiting.delete(id);
		if (error === undefined) waiting?.resolve(result);
		else waiting?.reject(new Error(error.message));
	}

	send(method: string, params: Any = {}, session = ""): Promise<Any> {
		if (this.closed) return Promise.reject(new Error("The browser ended."));
		return new Promise((resolve, reject) => {
			this.#waiting.set(++this.#id, { resolve, reject });
			const to = this.#child.stdio[3] as NodeJS.WritableStream;
			to.write(`${JSON.stringify({ id: this.#id, method, params, ...(session && { sessionId: session }) })}\0`);
		});
	}

	on(hears: Hears): void {
		this.#hears.add(hears);
	}
}
