# Walking the whole app

For the session that checks every screen and interaction. How the app should look is in [`look.md`](look.md); this is how to see
all of it. The first full walk was on 24 December 2026: 897 steps on a desktop and 944 on a phone, 90 and 98 screens and states.
**It is older than the phone's bar at the foot and the plugins Titles, Visuals and
Next.** Those had only their own tests since. Begin with them.

## Get it up

```sh
cd packages/studio                                   # Node 26 first in PATH, CHROMIUM_BIN set (AGENTS.md)
test/walk/up.sh 4747                                 # a Pi with work in it, held open; about a minute
node test/walk/crawl.cjs desktop 1 2                 # every control of every screen: hover, focus, press
node test/walk/crawl.cjs phone 1 2
SCHEME=dark LOOK=1 WALK_OUT=/tmp/pi-walk/dark node test/walk/crawl.cjs phone 0 2   # pictures only
node test/walk/flaws.cjs phone                       # what was found, and what is left to press by hand
node test/walk/faint.cjs                             # icons under 3 to 1, light and dark
node test/walk/fingers.cjs                           # swipes, a hold, Android's keyboard, on its side
node test/walk/keyboard.cjs                          # an iPhone's keyboard, imitated: what is left over it, Safari and Chrome
kill $(cat /tmp/pi-walk/pid)                         # by its id, never by a name; it takes its browser and folder along
```

- **`up.sh`** starts `test/rig.ts` with all our plugins (`RIG_BESIDE` for others, `RIG_BARE=1` without Studio) and fills it. Pictures
  and `<device>.json` go to `/tmp/pi-walk/seen` (`WALK_OUT`). A second rig on another port needs a `WALK` of its own.
- **One rig for each walk.** A walk presses things: two on one Pi change each other's screens.
- **WebKit is the crawl's engine**, as he uses Safari; `ENGINE=chromium` for Chrome. It needs `playwright-core`, which is not among
  our dependencies: `npm i --prefix /tmp/pt playwright-core`, its WebKit is in `~/Library/Caches/ms-playwright` (`PLAYWRIGHT=<folder>`
  for another place). `fingers.cjs` and Pi's own test kit are Chromium only: scripted touches need its input.
- **Look by hand:** the rig takes orders over HTTP: `curl -X POST --data-binary '<argument>' 127.0.0.1:4747/<order>`. Orders: `open`,
  `click`, `type`, `hover`, `key`, `size` (`phone`, `desktop`, `390x780`), `scheme`, `shot <file>`, `film` (slowed down, frame by
  frame), `eval`, `errors`, `made` (the ids).
- **`test/pi.ts` and `test/together.ts`** are for tests, not walks: a small Pi for each, several side by side.
- **Another Pi version:** put a copy of the repository beside a `node_modules` whose `@earendil-works/*` link to the installed Pi's.
  He runs 1.12.0, and we build on it. Nothing is written there.
- A whole crawl took 6 minutes with five pages at once (the last number); while others work take two, which is slower. Look at
  `uptime` before you blame a change.

What is in the rig: three projects, one folded; a session that waits for him, one at work for 15 minutes, one with a long answer (code,
table, quote, steps), one with a card, one with suggested replies and a web address as its name, one with a very long name, pinned, one
never written in, one in the Archive; a document, a board, a changed file in git, a Tutor topic. **Not in it, add them:** a project's
home with nothing in it, a pull request (`packages/worktrees/test/hub.ts`),
an empty Pi, fifty sessions. Since then it has three more sessions: drawn answers
of every kind, a model that fails, and 45 turns with steps.

## The screens

Get to each as he does, from Home, never by its address: that is how a missing way in is found. Each in light and dark, at 390 and 412
wide and at 1304, scrolled to its end, with Studio and once without.

- [ ] **Home:** the message box; Needs you, Working, Next, Earlier, with much, little and nothing (`packages/studio/test/home.test.ts` makes them); the project, model and folder menus under the box
- [ ] **Desktop bar:** Home, Coding, Tutor, Inbox, Settings, his name; "Needs you" while something waits; "1 plugin changed"
- [ ] **Phone's foot:** Pi mark, apps (scrolls sideways), Inbox with its count, an assistant at the edge. Top right: his initial, with Profile and Settings
- [ ] **Sidebar:** New session and its "+", Search, Pinned, projects folded and open, the "…" of a session and of a project, Archive,
      the layers switch in its three states, hidden (the slim column); on a phone the drawer
- [ ] **A project's page:** Pi's own start, with nothing in the project yet and with sessions
- [ ] **A session:** nothing said, working, a long answer, a question, failed, a card, a sent picture, a drawn answer, suggested
      replies, quiet lines ("Archived 2 sessions · Undo"); the steps opened; text selected (its small menu)
- [ ] **A chat's foot on a phone:** the table in Studio's README, there and back again: at rest, open, with words in it, recording, at work (`packages/studio/test/chat-foot.test.ts`)
- [ ] **Under the message box:** model (with none chosen too), Worktree and its sheet, where it works, context, cost; attach
- [ ] **Views of a session:** by "+" on a desktop, by its name on a phone: Files, a file, Terminals, Changes, Session info,
      New…; two side by side, one above the other, resized, closed
- [ ] **Document and board:** read, edit, comment; the board's tools and colours; alone and in a tab
- [ ] **Inbox:** empty, waiting (three in the rig: two for access, one question), one opened, and History once one is answered
- [ ] **Settings** of Global, a project and a session: every row's page, its "…", People, Groups, Invite links, Add access, New here,
      the switch to Private and its question
- [ ] **Plugins:** the list, each kind of plugin's page, Add plugin, the last apply, one that failed
- [ ] **Account:** Profile, Preferences (theme, language, detail, start app), Keyboard shortcuts, Sign in another device, Sign-ins
- [ ] **Search** with nothing, with hits, with none; the "…" of a hit
- [ ] **Tutor:** topics, New topic, a topic before and after its first questions, a lesson
- [ ] **Next:** its arrow in a session and on Home; it should point at what is there, and go when that is pressed

## The interactions

- [ ] **Press** every control. One that does nothing is a flaw, so is one that needs a second press
- [ ] **Hover** and **Tab:** each answers the pointer, each has one whole ring, in the order the eye goes; Escape closes the topmost
      thing alone and puts the focus back
- [ ] **Right click** a row: Pi's menu, the same as "…"
- [ ] **Hold** on a phone: a row (its menu), an icon of the
      foot, words in an answer (Safari's own selection)
- [ ] **Swipe:** right over a chat opens the drawer, also over code; from the very edge it is Safari's own Back; left closes it; over
      the foot's apps it scrolls and opens nothing
- [ ] **Drag:** a pane's tab, a divider, a session into another project; let go outside
- [ ] **Scroll** to the end of everything, also with a sheet open: what lies behind stays
- [ ] **Keyboard up** on a phone: field, Search, a sheet with a field. The foot and the row under the field go, the field stays in sight
- [ ] **Back and Forward** after each way in, also with a sheet open. **Reload** in the middle: working, a half-written message, a sheet
- [ ] **Turn the phone**, and make a desktop window narrow (48rem is where the phone's layout begins)
- [ ] **While something moves:** press during a transition; two presses quickly; `prefers-reduced-motion`
- [ ] **Two pages** on one session: what one does shows on the other

**Not pressed by the crawl** (`LATER` in `crawl.cjs`; `flaws.cjs` lists them): Delete, Archive, Move, Sign out, Remove, Add plugin, Make
private, the languages, Send, Pin. Do these by hand on the rig, last.

## Measure, don't look

A picture hid each of these; the number found it.

| What | How |
| --- | --- |
| In the middle, in one line | Middles from `getBoundingClientRect`, of the icon's drawing and not only its button. He sees 1px |
| Same room on both sides | The words' own box (`Range.getBoundingClientRect`) against the pane's edge |
| Can be pressed | `document.elementFromPoint` at the middle, and 22px up and down on a phone: is it still this control? |
| Contrast | Paint the colour on a canvas and read it back (`oklch`, opacity); for icons the path's `fill`, not the button's colour |
| Scrolls to its end | Set `scrollTop` huge, compare with `scrollHeight` |
| Nothing off the side | `document.documentElement.scrollWidth <= innerWidth` |
| Nothing jumps | Note positions in every `requestAnimationFrame` from before the page loads, print only the changes |
| Moves well | `film` on the rig; frames a second over 3 s |
| Off the scale | `READ` in `crawl.cjs`: text sizes, weights, corners and icon sizes that `look.md` doesn't have (spacing is held by `test/apart.ts`) |

## How quick it is

```sh
cd packages/studio                                   # as above; much.ts is a Pi of its own, as full as his
node --import @earendil-works/pi-roam/v1/testing/register test/walk/much.ts /tmp/pi-much.json >/tmp/pi-much.log 2>&1 &
ENGINE=webkit node test/walk/switches.cjs /tmp/pi-much.json 5         # Safari's engine: what his iPhone has
node test/walk/switches.cjs /tmp/pi-much.json 5                       # Chrome's, 4 times slower
ENGINE=webkit FAR=80 node test/walk/switches.cjs /tmp/pi-much.json 2  # with Pi 80 ms away
```

From the finger's press: the first sign, the new screen there, and all of it still. Look at `uptime` first; it is no test, as a busy Mac makes all
of it slower. Safari's engine first: what is slow in one is often quick in the other.

- **A `:has()` that looks for a bare element** (`:not(:has(button))`) in a rule with others nested in it cost Safari 0.3 s at each long chat opened and
  left (3771e4a). Take rules away one by one to find such a one.
- **Pi's own:** loading its code colouring holds the page for 1.1 s and then 0.75 s in Safari on a Mac, once after each start (`idle.ts` has it
  come after the first chat). In Chrome any one of four `:has()` rules of Pi's has the whole page's style worked out anew at each change.

- **His iPhone has iOS 27** (he said so, 28 December 2026): Pi's chat list goes its way for Safari 27 there, not the one for older ones.
- **Playwright's WebKit is newer than his iPhone:** it knew `d` in a style sheet, his Safari didn't, so icons got thicker there and the Inbox's was gone. What
  only the newest Safari has isn't used.
- **Coding was the slow one** (his film, 27 December: 0.7 s, the others 0.2): Pi builds the whole chat anew at each return. It is kept now
  (`studio/page-kept.tsx`), 1.7 s to 0.6 on a Mac slowed four times. The first time after a load is as before.

## What took several rounds

- **Safari only:** after Back, the session's title lay over New session; "1 plugin changed" lay over the creature that needs you. Chrome
  showed neither. The mark I first took for an animation, and was wrong.
- **Home didn't scroll on a phone.** Every picture of its top was fine.
- **Send's arrow** was 2.3 to 1: a rule that keeps icons grey caught it, and my contrast check read only text.
- **The aurora** on New session ended short of the pane's foot. Look at the last row of pixels, with the room for the iPhone's bar too
  (set `--safe-area-inset-bottom`).
- **A swipe that opened the wrong session**, only while the page was busy.
- **A chat that opened in the middle**, with drawn answers in it, in Safari always and in Chrome now and then. The list's place, noted in
  every frame, told it: a step up of 57 that nobody made.
- **A tool that lies:** a hidden sheet read as open, an animation caught halfway, a wait that saw the page before. When a test gives
  different answers, record what is there; don't run it again.

## Most likely to be off

- **While a page loads** Pi measures its title bar a frame or two after the sidebar stands: what is laid out from that jumps. All sessions
  did, by a row, until Studio stopped asking (`studio/ground.module.css`). `test/pages.test.ts` holds it.
- **Our plugins side by side:** two marks for one spot, in the message box, the row under it and the title bar. Each was tested alone.
- **What Pi draws and we only colour:** settings pages, plugins, dialogs. Studio finds parts of them by class name, so a new Pi version can
  lose them quietly (a test holds the ones it names).
- **Long words:** German, a session called by a web address, a branch's name, a person's name.
- **Small on a phone:** controls under the message box and in Pi's own rows are often under 44px to the finger. The crawl counts
  anything under 32px and found 85.
- **The first second** after a reload: Pi loads its code colouring and can stand still for up to a second.

## Never got to

- **A real iPhone.** Everything above is Safari's engine on a Mac: no real keyboard, bars, rubber band, hold or text selection.
- The rest of the dark walk: its pictures were taken, nothing was pressed in it.
- Firefox, an iPad's width, larger text or zoom, a screen reader.
- Another person: a Viewer's or Editor's screens, two people in one session, an invite link opened by someone new.
- Bad connections: offline, coming back, a server that restarts under an open page.
- Being signed out, the first start of an empty Pi, a machine over SSH.
