// This browser: whether it can show notifications, and turning them on in it. Browser only.
import { APP, KEPT, PRESSED, SCOPE, SERVICE } from "./service.ts";

/** `add`: an iPhone or iPad, which lets only an app on the Home Screen do it. */
export type Able = "yes" | "add" | "no";

export const isApple = (): boolean =>
	/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isApp = (): boolean =>
	(navigator as { readonly standalone?: boolean }).standalone === true ||
	matchMedia("(display-mode: standalone)").matches;

export function able(): Able {
	if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "yes";
	return isApple() && !isApp() ? "add" : "no";
}

/** Whether the person or the browser said no: only its own settings change that. */
export const isBlocked = (): boolean => able() === "yes" && Notification.permission === "denied";
export const isAllowed = (): boolean => able() === "yes" && Notification.permission === "granted";

/** This browser's own name for itself, kept in it. */
export function deviceId(): string {
	const at = "tung.notify.device";
	const kept = localStorage.getItem(at);
	if (kept !== null) return kept;
	const made = [...crypto.getRandomValues(new Uint8Array(16))]
		.map((byte) => byte.toString(16).padStart(2, "0"))
		.join("");
	localStorage.setItem(at, made);
	return made;
}

export const zone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Our worker for `scope`. Where there is none, the browser answers with Pi's own. */
async function workerFor(scope: string): Promise<ServiceWorkerRegistration | undefined> {
	const found = await navigator.serviceWorker.getRegistration(scope);
	return found !== undefined && new URL(found.scope).pathname === scope ? found : undefined;
}

/** What our worker's addresses begin with here: `APP` in Pi's app on Android, and in a tab beside it once the app has one. */
const front = async (): Promise<string> => (isInApp() || (await workerFor(APP + SCOPE)) !== undefined ? APP : "");
const isInApp = () => location.pathname.startsWith(`${APP}/`);

/** Whether this is a tab and the app tells this device: what the tab may show says nothing of the app then. */
export const isBesideApp = async (): Promise<boolean> => !isInApp() && (await front()) === APP;

const registration = async () => workerFor((await front()) + SCOPE);

/** Our worker, once it runs. */
async function running(): Promise<ServiceWorkerRegistration> {
	const at = await front();
	const found = await navigator.serviceWorker.register(at + SERVICE, { scope: at + SCOPE });
	if (found.active) return found;
	const worker = found.installing ?? found.waiting;
	if (!worker) return found;
	await new Promise<void>((resolve, reject) => {
		const look = () => {
			if (worker.state === "activated") resolve();
			else if (worker.state === "redundant") reject(new Error("the service worker didn't start"));
		};
		worker.addEventListener("statechange", look);
		look();
	});
	return found;
}

export type Subscription = { readonly endpoint: string; readonly p256dh: string; readonly auth: string };

/** Subscribes this browser with `key`, or finds that it is. It must be allowed already. */
export async function subscribe(key: string): Promise<Subscription> {
	const { pushManager } = await running();
	const before = await pushManager.getSubscription();
	if (before !== null && keyOf(before) !== key) await before.unsubscribe();
	const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
	const { endpoint, keys } = subscription.toJSON();
	if (endpoint === undefined || keys?.p256dh === undefined || keys.auth === undefined)
		throw new Error("the browser gave no address");
	if ((await front()) === APP) {
		// The one from before the app had its own: Android shows what comes to it as Chrome's, or not at all.
		const old = await workerFor(SCOPE);
		await end(old);
		await old?.unregister();
	}
	return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
}

const keyOf = ({ options }: PushSubscription): string | undefined => {
	const key = options.applicationServerKey;
	if (key === null) return undefined;
	const text = btoa(String.fromCharCode(...new Uint8Array(key)));
	return text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export async function unsubscribe(): Promise<void> {
	if (able() === "yes") await end(await registration());
}

async function end(found: ServiceWorkerRegistration | undefined): Promise<void> {
	await (await found?.pushManager.getSubscription())?.unsubscribe();
	for (const one of (await found?.getNotifications()) ?? []) one.close();
}

/** Takes away the notifications that are not in `out` any more, but for the one named `keep`. */
export async function tidy(out: readonly string[], keep: string): Promise<void> {
	if (able() !== "yes") return;
	for (const one of (await (await registration())?.getNotifications()) ?? [])
		if (one.tag !== keep && !out.includes(one.tag)) one.close();
}

/** Longer ago, a press led somewhere else already. */
const PRESS_LASTS = 60_000;

/** Where a press on a notification leads, once: asked as the page comes to the front, and when the worker says so. */
export async function takePressed(): Promise<string | undefined> {
	if (!("caches" in window) || able() !== "yes") return undefined;
	if (!(await caches.has(KEPT))) return undefined;
	const kept = await caches.open(KEPT);
	const found = await kept.match(PRESSED);
	if (found === undefined || !(await kept.delete(PRESSED))) return undefined;
	const { go, at } = (await found.json()) as { readonly go: string; readonly at: number };
	return Date.now() - at < PRESS_LASTS && go.startsWith("/") && !go.startsWith("//") ? go : undefined;
}

/** Calls `then` whenever there may be a press to follow. */
export function onPressed(then: () => void): () => void {
	const hears = (event: MessageEvent) => {
		if ((event.data as { readonly kind?: unknown } | null)?.kind !== PRESSED) return;
		event.ports[0]?.postMessage(true);
		then();
	};
	const shown = () => {
		if (document.visibilityState === "visible") then();
	};
	const worker = able() === "yes" ? navigator.serviceWorker : undefined;
	worker?.addEventListener("message", hears);
	// What was said before anyone listened comes now.
	worker?.startMessages();
	document.addEventListener("visibilitychange", shown);
	window.addEventListener("focus", then);
	shown();
	return () => {
		worker?.removeEventListener("message", hears);
		document.removeEventListener("visibilitychange", shown);
		window.removeEventListener("focus", then);
	};
}
