// What makes one assistant another: a name, a manner, a look and lines of his own, where he appears and what he may do at
// first. All else (the window, the memory, what is asked first) is the same for each. Plain data, so that the server hands
// the cast to the page and to his agent as it is (`Cast`, `contract.server.ts`).
import { arr, int, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { Say } from "./abilities.ts";

/** Drawings in rows of letters: a letter is a colour (`face.module.css`), `.` is nothing; 16 wide, from the row under the top. */
const Look = obj({
	/** All of him but his feet, at the size of an icon. */
	small: str(),
	/** At full size in parts, which move apart from each other: his head without eyes, all under it, and his night's cap over it. */
	head: str(),
	body: str(),
	nightcap: str(),
	/** Where his eyes are, `[x, y]` each, and the first of the two columns of each foot, `[left, right]`. */
	eyes: arr(arr(int())),
	feet: arr(int()),
	/** What he holds at full size (`figure.tsx`): a butler's tea and tray, or a barista's cup and kettle. Left out: a butler's. */
	kit: opt(oneOf("butler", "barista")),
});
export type Look = Static<typeof Look>;

export const Character = obj({
	/** For good: what is kept of him is kept under it. */
	id: str(),
	/** His session's name, and so the one under everything he writes elsewhere. */
	name: str(),
	/** Who he is, told to his agent as "You are …". */
	who: str(),
	/** What he is for beyond what every assistant is told: his job, in his instructions. `""`: nothing more. */
	brief: opt(str()),
	lines: obj({ asks: str(), failed: str(), looks: str(), runs: str() }),
	look: Look,
	/** The apps his face and Cmd+I are in, by their ids ("tung.coffee.app"); left out: every page. */
	apps: opt(arr(str())),
	/** The person's say at first, where it isn't as for Alfred (`AT_FIRST`). */
	may: opt(
		obj({ read: opt(Say), work: opt(Say), write: opt(Say), settings: opt(Say), delete: opt(Say), people: opt(Say) }),
	),
});
export type Character = Static<typeof Character>;

export const memoryOf = ({ name }: Character): string => `What ${name} remembers`;

/** Whether `him` stands on a page that shows the app `app` (`undefined`: no app). */
export const appearsIn = ({ apps }: Character, app: string | undefined): boolean =>
	apps === undefined || (app !== undefined && apps.includes(app));
