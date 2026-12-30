// What the page and the phone apps ask the server for: the person's own list, and the routes that take and give its files.
//
//   POST /x/tung.scratch/add          { text, secret?, from? } as JSON: a text, link or password (the phones' share sheet)
//   POST /x/tung.scratch/file?name=&from=   the file's bytes as the body, its type as Content-Type
//   GET  /x/tung.scratch/file/<id>    the file, saved under its name (`?inline` shows a picture instead)
//
// Each is signed in as the person, as the page is (a cookie) or the phone apps are (their token).
import { arr, bool, int, method, obj, oneOf, Server, type Static, str } from "@earendil-works/pi-roam/v1";
import { scratchPlugin } from "./plugin.ts";

export const ScratchApp = scratchPlugin.app("app");

/** How long an item stays: a day, a password an hour, a pinned one until it is deleted. */
export const DAY_MS = 24 * 3600 * 1000;
export const SECRET_MS = 3600 * 1000;
/** A file up to this size is taken. */
export const MAX_FILE = 100 * 1024 * 1024;

export const Kind = oneOf("text", "secret", "file");
export type Kind = Static<typeof Kind>;

/** One item. `from`: the device it came from, as it named itself; `name`, `type` and `size` are a file's. */
export const Item = obj({
	id: str(),
	at: int(),
	from: str(),
	kind: Kind,
	text: str(),
	name: str(),
	type: str(),
	size: int(),
	pinned: bool(),
});
export type Item = Static<typeof Item>;

/** When an item goes by itself; `Infinity` for a pinned one. */
export const endOf = (item: Pick<Item, "at" | "kind" | "pinned">): number =>
	item.pinned ? Number.POSITIVE_INFINITY : item.at + (item.kind === "secret" ? SECRET_MS : DAY_MS);

/** The person's list, newest first, pinned ones on top. */
export const MyScratch = scratchPlugin.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { items: arr(Item) },
	methods: {
		add: method(obj({ text: str(), secret: bool(), from: str() }), obj({ id: str() })),
		pin: method(obj({ id: str(), pinned: bool() })),
		/** Hidden at once, gone for good a minute later unless `restore` takes it back. */
		remove: method(obj({ id: str() })),
		restore: method(obj({ id: str() })),
		/** A text's or a password's words, changed. */
		edit: method(obj({ id: str(), text: str() })),
	},
});

export const ADD_PATH = scratchPlugin.route("add");
export const FILE_PATH = scratchPlugin.route("file");
