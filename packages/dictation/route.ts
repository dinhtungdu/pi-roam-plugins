// What the page and the server say to each other. Requests of their own and not a held object's calls, as a phone that is
// locked drops its connection to Pi and has it back later: each stands alone and may be sent again.
//
//   PUT    <path>/<id>/<part>/<n>?place=   a few seconds of sound, the n-th of its part
//   POST   <path>/<id>                     it is all there: `Written`, waiting a while for it
//   POST   <path>/<id>/send                `Order`: write it down and send it, whatever becomes of the page
//   POST   <path>/<id>/back?by=            not sent after all: `Returned`, what was typed around it, for one who asks
//   DELETE <path>/<id>                     the words are in the message, or nobody wants them
//   GET    <path>?place=                   `Left`: what was said there and never written down
//   GET    <path>/ready                    `Ready`: whether this machine can write down anything at all; its model loads meanwhile
//
// What is being sent, and what came back, is told to each page as it changes: `Outgoing`.
import { arr, int, obj, oneOf, opt, Server, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SendPart, SendTo, WhenBusy } from "@earendil-works/pi-roam/v1/sessions";
import { dictationPlugin } from "./plugin.ts";

export const PATH = dictationPlugin.route("sound");

/** A few seconds of sound are far less. */
export const PIECE_MAX = 1024 * 1024;
/** What may stand around the words is as long as a message of Pi's, in letters of up to four bytes. */
export const ORDER_MAX = 5 * 1024 * 1024;

export type Written =
	| { readonly kind: "working" }
	| { readonly kind: "written"; readonly text: string }
	/** `missing`: what isn't installed, by the name a person installs it by. */
	| { readonly kind: "failed"; readonly why: "setup"; readonly missing: string }
	| { readonly kind: "failed"; readonly why: "gone" | "broken" };

export type Ready = { readonly missing: string | null };

export type Left = { readonly id: string; readonly seconds: number } | null;

/** A recording to be sent as its person's message, as Pi's own Send would send what stands in the field. */
export const Order = obj({
	session: SessionId,
	conversation: ConversationKey,
	/** What stood in the field, `words` in the place of what was said. */
	parts: arr(SendPart, { min: 1, max: 1_000 }),
	words: str({ min: 8, max: 100 }),
	whenBusy: WhenBusy,
	to: SendTo,
	/** So many pieces of sound it is. */
	pieces: int({ min: 1 }),
	seconds: int({ min: 0 }),
});
export type Order = Static<typeof Order>;

/**
 * Why one wasn't sent: nothing was `heard`, something isn't installed (`setup`), the model failed (`broken`), its sound
 * never came whole (`cut`), its person may not write there any more (`closed`), Pi didn't take it (`unsent`), or its
 * person took it back (`undone`).
 */
export const Why = oneOf("heard", "setup", "broken", "cut", "closed", "unsent", "undone");
export type Why = Static<typeof Why>;

/** `null`: it was sent already, or another page has it. */
export type Returned = { readonly order: Pick<Order, "parts" | "words"> | null };

/** One on its way (`why` left out), or one that came back and waits for a word on it. */
export const Item = obj({
	id: str(),
	/** As a page names the place it is written at. */
	place: str(),
	seconds: int({ min: 0 }),
	why: opt(Why),
	missing: opt(str()),
});
export type Item = Static<typeof Item>;

/** What the person who holds it said and has sent, in the order they did, until it is. */
export const Outgoing = dictationPlugin.remote("outgoing", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { items: arr(Item) },
});
