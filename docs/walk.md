# Checking the whole app

How to go through every screen and interaction. [`look.md`](look.md) says how it should look.

The first full pass was on 24 December 2026: 897 steps on a desktop, 944 on a phone. **It is older than the phone's bottom bar, Titles, Visuals and
Next.** Those have only had their own tests, so start with them.

## Start it

```sh
cd packages/studio                                   # Node 26 first in PATH, CHROMIUM_BIN set (AGENTS.md)
test/walk/up.sh 4747                                 # a Pi with sample work, kept open; about a minute
node test/walk/crawl.cjs desktop 1 2                 # every control on every screen: hover, focus, press
node test/walk/crawl.cjs phone 1 2
SCHEME=dark LOOK=1 WALK_OUT=/tmp/pi-walk/dark node test/walk/crawl.cjs phone 0 2   # pictures only
node test/walk/flaws.cjs phone                       # what was found, and what to press by hand
node test/walk/faint.cjs                             # icons under 3 to 1 contrast, light and dark
node test/walk/fingers.cjs                           # swipes, a hold, Android's keyboard, landscape
node test/walk/keyboard.cjs                          # a simulated iPhone keyboard, Safari and Chrome
kill $(cat /tmp/pi-walk/pid)                         # stop by id, never by name; also ends its browser and folder
```

- **`up.sh`** starts `test/rig.ts` with all our plugins and fills it. `RIG_BESIDE` picks others, `RIG_BARE=1` leaves Studio out. Pictures and
  `<device>.json` go to `/tmp/pi-walk/seen` (`WALK_OUT`). A second rig needs another port and its own `WALK`.
- **Use one rig per run.** Two on one Pi change each other's screens.
- **The crawl uses WebKit**, because he uses Safari. `ENGINE=chromium` uses Chrome. It needs `playwright-core`, which isn't a dependency of ours:
  `npm i --prefix /tmp/pt playwright-core` (`PLAYWRIGHT=<folder>` for another place). Its WebKit is in `~/Library/Caches/ms-playwright`.
  `fingers.cjs` and Pi's test kit need Chromium.
- **Control the rig by hand:** `curl -X POST --data-binary '<argument>' 127.0.0.1:4747/<order>`. Orders: `open`, `click`, `type`, `hover`, `key`, `size` (`phone`,
  `desktop`, `390x780`), `scheme`, `shot <file>`, `film` (slow motion, frame by frame), `eval`, `errors`, `made` (the ids).
- **`test/pi.ts` and `test/together.ts`** are for tests: a small Pi each, several at once.
- **Another Pi version:** put a copy of the repository beside a `node_modules` whose `@earendil-works/*` link to that Pi. Don't write to his install.
- A full crawl takes 6 minutes with five pages at once (the last number). Use two while others work. Check `uptime` before you blame a change.

The rig has three projects (one folded), sessions in most states (waiting, working, long answer, card, suggested replies, very long name, never used,
archived, drawn answers, failing model, 45 turns), a document, a board, a changed file and a Tutor topic. **Missing, add if needed:** an empty project, a pull
request (`packages/worktrees/test/hub.ts`), an empty Pi, fifty sessions.

## Screens

Start from Home and go the way he does, never by address. That is how you find missing ways in. Check each in light and dark, at 390, 412 and 1304 wide,
scrolled to the end, with Studio and once without.

- [ ] **Home:** message box; Needs you, Working, Next, Earlier, with much, little and nothing (`packages/studio/test/home.test.ts` makes them); the project,
      model and folder menus
- [ ] **Desktop bar:** Home, Coding, Tutor, Inbox, Settings, his name; "Needs you"; "1 plugin changed"
- [ ] **Phone's bottom bar:** Pi mark, apps (scrolls sideways), Inbox with count, an assistant at the edge. Top right: his initial, with Profile and Settings
- [ ] **Sidebar:** New session and its "+", Search, Pinned, folded and open projects, the "…" of a session and a project, Archive, the layers switch in all
      three states, hidden (slim column); the drawer on a phone
- [ ] **A project's page:** empty and with sessions
- [ ] **A session:** empty, working, long answer, question, failed, card, sent picture, drawn answer, suggested replies, quiet lines, open steps, selected text
- [ ] **A chat's foot on a phone:** everything in the table in Studio's README, there and back: at rest, open, with text, recording, working
      (`packages/studio/test/chat-foot.test.ts`)
- [ ] **Under the message box:** model (also with none chosen), Worktree and its sheet, where it works, context, cost, attach
- [ ] **Views of a session** ("+" on a desktop, its name on a phone): Files, a file, Terminals, Changes, Session info, New…; side by side, stacked, resized,
      closed
- [ ] **Document and board:** read, edit, comment; the board's tools and colours; alone and in a tab
- [ ] **Page bar and Comments,** on a widget, a document and a board, alone and beside the chat: copy, download, More; press a part, mark words, press beside it,
      Escape in the page and in the box, a place far down, done, all comments, a new version
- [ ] **Inbox:** empty, waiting (three in the rig), one opened, and History
- [ ] **Settings** of Global, a project and a session: every row, its "…", People, Groups, Invite links, Add access, New here, Private and its question
- [ ] **Plugins:** the list, each kind of plugin's page, Add plugin, the last apply, one that failed
- [ ] **Account:** Profile, Preferences (theme, language, detail, start app), Keyboard shortcuts, Sign in another device, Sign-ins
- [ ] **Search:** empty, with hits, with none; the "…" of a hit
- [ ] **Tutor:** topics, New topic, a topic before and after its first questions, a lesson
- [ ] **Next:** its arrow in a session and on Home. It should point at something visible and go when that is pressed

## Interactions

- [ ] **Press** every control. It is a flaw if nothing happens or it needs a second press
- [ ] **Hover and Tab:** each control reacts and has one full focus ring, in reading order. Escape closes only the top layer and returns the focus
- [ ] **Right click** a row: the same menu as "…"
- [ ] **Hold** on a phone: a row (its menu), a bar icon, text in an answer (Safari's selection)
- [ ] **Swipe:** right over a chat opens the drawer, also over code; from the very edge it is Safari's Back; left closes it; over the bar's apps it only scrolls
- [ ] **Drag:** a pane's tab, a divider, a session into another project; let go outside
- [ ] **Scroll** everything to the end, also with a sheet open: the page behind stays still
- [ ] **Keyboard up** on a phone: field, Search, a sheet with a field. The bar and the row under the field go, the field stays visible
- [ ] **Out of Settings** of a page, a session and Global: Back in the bar, and the app's button, lead to where you were
- [ ] **Back and Forward** after each way in, also with a sheet open. **Reload** while working, with a half-written message, with a sheet open
- [ ] **Turn the phone**, and narrow a desktop window (the phone layout starts at 48rem)
- [ ] **During motion:** press during a transition, press twice quickly, `prefers-reduced-motion`
- [ ] **Two pages** on one session: changes in one show in the other

**The crawl doesn't press** (`LATER` in `crawl.cjs`; `flaws.cjs` lists them): Delete, Archive, Move, Sign out, Remove, Add plugin, Make private, languages, Send,
Pin. Do these by hand on the rig, last.

## Measure, don't look

Pictures missed all of these. Numbers found them.

| What | How |
| --- | --- |
| Centred, on one line | Centres from `getBoundingClientRect`, of the icon's drawing, not only its button. He sees 1px |
| Same space on both sides | The text's own box (`Range.getBoundingClientRect`) against the pane's edge |
| Can be pressed | `document.elementFromPoint` at the centre, and 22px up and down on a phone |
| Contrast | Paint the colour on a canvas and read it back (`oklch`, opacity). For icons use the path's `fill` |
| Scrolls to its end | Set a huge `scrollTop`, compare with `scrollHeight` |
| Nothing off the side | `document.documentElement.scrollWidth <= innerWidth` |
| Nothing jumps | Record positions in every `requestAnimationFrame` from before the page loads, print the changes |
| Smooth motion | `film` on the rig; frames per second over 3 s |
| Off the scale | `READ` in `crawl.cjs`: text sizes, weights, corners and icon sizes not in `look.md`. `test/apart.ts` checks spacing |

## Speed

```sh
cd packages/studio                                   # as above; much.ts is its own Pi, as full as his
node --import @earendil-works/pi-roam/v1/testing/register test/walk/much.ts /tmp/pi-much.json >/tmp/pi-much.log 2>&1 &
ENGINE=webkit node test/walk/switches.cjs /tmp/pi-much.json 5         # Safari's engine, like his iPhone
node test/walk/switches.cjs /tmp/pi-much.json 5                       # Chrome's, slowed 4 times
ENGINE=webkit FAR=80 node test/walk/switches.cjs /tmp/pi-much.json 2  # with Pi 80 ms away
```

It measures from the press to the first sign, to the new screen, and to everything still. Check `uptime` first; a busy Mac slows it all. Test Safari's engine
first, as the two often differ.

- **`:has()` can be slow.** One that looked for a bare element (`:not(:has(button))`), in a rule with others nested in it, cost Safari 0.3 s for each long chat
  (3771e4a). Remove rules one by one to find such a one. In Chrome, any of four `:has()` rules of Pi's restyles the whole page at each change.
- **A `:has()` needs something before it** (30 December 2026). `:has(> x)` alone, or `> :not(:has(x))`, is tried on every element, and then
  almost any change, a streamed word or a sheet opening, restyles the whole page in Chrome. Put a class or attribute in front
  (`[class*="_rows_bubble"]:has(…)`). A mark that changes often goes on `<html>` from code, not into `:root:has()`, and no rule under it ends
  in a bare `*`. Showing the list of sessions went from 29 to 12 ms of style. CSS modules rename `#id`: write `[id="root"]`.
- **Pi's code colouring** blocks the page for 1.1 s, then 0.75 s, in Safari on a Mac, once per start. `idle.ts` delays it until after the first chat.
- **His iPhone has iOS 27** (28 December 2026), so Pi's chat list uses its Safari 27 path there.
- **Playwright's WebKit is newer than his iPhone.** It supported `d` in a style sheet; his Safari didn't, and icons broke. Don't use features only the newest
  Safari has.
- **Coding was slow to return to** (0.7 s, others 0.2), because Pi rebuilds the chat each time. `studio/page-kept.tsx` now keeps it: 1.7 s became 0.6 on a Mac slowed
  four times. The first open after a load is unchanged.

## Bugs that were hard to find

- **Safari only:** after Back, the session's title covered New session, and "1 plugin changed" covered a creature. Chrome showed neither.
- **Home didn't scroll on a phone.** Every picture of its top looked fine.
- **Send's arrow** had 2.3 to 1 contrast. The check read only text.
- **The aurora** ended short of the pane's bottom. Check the last row of pixels, also with `--safe-area-inset-bottom` set.
- **A swipe opened the wrong session**, only while the page was busy.
- **A chat with drawn answers opened in the middle.** Recording the scroll position every frame showed a jump of 57 that nobody made.
- **Tools can mislead:** a hidden sheet read as open, an animation caught halfway, a wait that saw the old page. If a test gives different answers, record what is
  there instead of running it again.

## Where to look first

- **While a page loads:** Pi measures its title bar a frame or two late, so layout based on it jumps. `test/pages.test.ts` checks the fix
  (`studio/ground.module.css`).
- **Our plugins together:** two things in one spot, in the message box, the row under it or the title bar. Each was tested alone.
- **What Pi draws and we only style:** settings, plugins, dialogs. A new Pi version can break these quietly. A test covers the class names we use.
- **Long words:** German, web addresses, branch names, people's names.
- **Small targets on a phone:** controls under the message box and in Pi's rows are often under 44px. The crawl found 85 under 32px.
- **The first second** after a reload, while Pi loads its code colouring.

## Never checked

- **A real iPhone.** All of this is Safari's engine on a Mac.
- Most of dark mode: pictures were taken, nothing was pressed.
- Firefox, iPad width, larger text or zoom, a screen reader.
- Another person: Viewer and Editor screens, two people in one session, a new person's invite link.
- Bad connections: offline, reconnecting, a server restart under an open page.
- Signed out, an empty Pi's first start, a machine over SSH.
