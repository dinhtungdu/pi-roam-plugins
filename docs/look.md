# How the app should look

Read this before you draw or polish a screen. Labels say where a rule comes from:

- **Tung:** his words or choice. Wins over everything else.
- **Settled:** shipped after his feedback, and he didn't object.
- **List:** from [a designer's 7,000 corrections](https://x.com/gwevans6/status/2135441238375489556) of AI-made screens. Tung sent it.
- **Ours:** our conclusion. Change it for a good reason.

No label means that is how it is today. If something isn't covered, decide and say so.

The look comes from `packages/studio`, which sets Elanor's tokens. **Never copy its values into a plugin.** Use Elanor's tokens
(`--semantic-…`) and Pi's own parts, then check your screen with Studio on and off.

## What he wants

- **Tung:** "something minimal, simple, no brainer to navigate and understand, then beautiful". In that order.
- **Tung:** "My attention is limited. I want to protect my attention, so I want calmer. Everything calmer." Nothing moves by itself
  where he reads. Colour is for what is on or needs him. If a row can go, it goes.
- **Tung:** "I like the level of polish from Rex" (Superlogical's terminal app). "Make me wow", "refreshing", "more modern".
- **Tung:** "respect the primitive … elevate other plugins as well". "Consistent and unified look for everything." Don't add a second
  version of something Pi has.
- **Tung:** a bar is for "quick switching to what matters". Rarely used things go elsewhere.

| Tung said | So |
| --- | --- |
| "doesn't feel [like it] belong[s]" (a button beside others) | Match the shape, size and quiet ink of its neighbours |
| "unbalanced", "unify"; "ratio of icon to the element" | One icon and button size per bar, equal space on both sides |
| "not aligned?", "are these center aligned" (1px off) | He sees one pixel. Measure centres and test them |
| "unbalanced and tight" (a two-line text on the next one) | Equal space above and below each part, a hairline between two parts of one box |
| "the input and spacing around it looks ugly" (a field in a row) | Show the value at the row's end. Make it look like a field only when pointed at or in use |
| "it leaves a big gap from the lock to the three dots icon" | A sign about a name goes right after it. Only what is at the row's end makes way for the dots |
| "Dont need the conversation title. Even the avatar maybe … Open button probably dont need. Chevron right is enough" | One line and a chevron. The whole row is the button |
| "message and action look the same" (Archived, Undo) | The message is second ink, 400. The action is ink, 500, 16 away, without its own background: a box in a box was "ugly, spacing padding is off". The note is one pill, 44 high, 20 at both ends, a hairline between (`replies/done.module.css`) |
| "Archive should be an action, not a prompt." | If a press can do it, it does it, with its own icon. Only words for the agent get the send arrow |
| "On mobile, when you are in a thread, how do you perform an action like Archive? … like a dead end." | Press the open thing's name to get Pi's menu for it |
| "The home screen, I think right now it's focused too much on coding" | Home shows all of Pi, sorted by what needs him. The message box stays on top, "more balanced" |

## Words

- **List:** remove every word a person can act without. **Tung:** no label for what is already plain. **Ours:** if it needs
  explaining, cut it.
- **List:** say each fact once per page. Use one term for one thing everywhere.
- **List:** buttons name the action: "Create topic", never "Submit". One to three words, verb first.
- **List:** plain, literal words. No slogans, no "X, not Y", no small capitals above a title.
- No jargon, exclamation marks or "successfully". A hint is one short line or none.
- **Tung, over the list:** join short facts in a quiet line with " · ".

## Less

- One thing stands out per screen, with one main button, in ink. The rest is quiet.
- **List:** no count, time or number that nobody acts on. Session cost and context are one press away (**ours**).
- **List:** few borders, never a box in a box, no coloured left edge. List rows have no border. A **card** is only for what waits on
  him.
- **List:** badges only for exceptions: an icon or dot and a word or two. How something ended goes in its quiet line (**ours**).
- **List:** no decorative glow, gradient or sparkle. **Tung, over the list:** the aurora on New session and the creatures stay. Add no
  more.
- **List** ([part 2](https://x.com/gkurttech/status/2136422260567314558)): no dot beside words that already say it, no arrows or odd
  characters in sentences, no made-up numbers, no scrollbar where nothing scrolls.
- **List:** hide what doesn't apply. An empty page says in one line what will be here, with one button if he can start something. No rows
  of disabled buttons.
- **Icons** are Pi's, from `/v1/web`, in `--semantic-color-icon-secondary`. No emoji. They stand alone only in the phone's bar (**Tung:**
  "remove the text … compact"). Elsewhere an action has a word.
- **Tung**, 27 December: "Make all icon thin follow the new icons of the bar." Studio thins Pi's icons (`studio/thin.mjs`). Draw your own 24
  by 24, lines of 1.35 with round ends, no fill. An app uses one icon everywhere (**ours**).

## Pages agents make

- **Tung**, 29 December, of a study handed over as a text document: "a lot of text and it look really boring … Make it delightful reading
  experience by default … We need to raise the quality bar of our default." For "every session, every artifact we make".
- **Tung**, of the first such page: "too big when I'm reading on desktop … too little information. The font size is too big … a lot of scrolling". So an
  app's type sizes, not a poster's: facts in lines, the reason one press away.
- **Tung**, 31 December, of the Pi Durable Technical Manual: "quite like this style, let's make it default for now". So pages wear it: warm paper,
  thin rules, framed and numbered figures, typewriter labels, an italic line under the title. This is for pages, not for Pi's screens.
- So what is more than a quick answer is a page (an HTML widget), never a wall of text. The standard and the starter are the skill `page`
  (`~/.agents/skills/page`). Visuals' guide sends every session to it, Coordinator's prompt every thread.

## Layout

- **List:** group what belongs together, with more space before the next group. Put a control beside what it changes.
- **List rows:** icon, name (500, one line, cut with …), one quiet line, time at the end. On hover the row lights up and its actions
  replace the time. An action that does something is ink with a grey icon. **Tung:** no button where the whole row can be pressed; a
  chevron is enough.
- **Alignment:** text lines up with text, icons with icons. Without a box, a row's text starts under the page's name and its hover extends
  12 past it. In a box, text is 12 further in (**ours**).
- **Page name on a phone** goes in the bar: 16, 600, a back chevron before it, and a "+" in ink at the end for the page's one action. The
  page starts right below: 8 to a row, 16 to text. An empty page has the button in words instead of the "+". **Tung:** "we don't use the
  title bar enough. It's just a waste of space." "Not too dense, but not too loose either."
- **Page name on a desktop** is above the list, 20, 600, with its one button at the end of that line. A topic or coordinator opened from it
  has its name in the bar, behind a chevron (`tutor/page-head.tsx`, `tutor/tutor-bar.tsx`).
- **A chat** starts 8 under its pane's edge, plus a message's own space (`studio/places.module.css`).
- **Same frame, different content.** **Tung:** "I don't need every app to look the same. The app should be designed the way its
  functionality is behaving. But something should be consistent." The bar, edges, heights, type, colours, way back, and place of times and
  actions are the same everywhere. The content follows the app: Tutor's rows show skill rings, Coordinator's show working threads. Ask what a
  person comes to see, and give that the space.
- **Tutor's topic** is a path (**Tung** chose it from three drafts): skills in learning order, dots filled by level, amber when a review is
  due. The page opens at the current skill, which has the main button.
- **An app's list** (**ours**): 16 under the name on a desktop, icon 33, last active first. `studio/test/pages.test.ts` compares Tutor's and
  Coordinator's. Add new apps there.
- **Tung:** two buttons side by side are 8 apart, on a phone too: "Why is there so big space between the stop and the send button now?" Each
  still has 44 to press, by extending outwards.
- The second button beside the main one is ink, with the same height and type. Blue would look like a link (**ours**).
- **Settled:** an overlay covers its whole pane. Use `isolation` on the pane, never a bigger z-index.

## Values

From `packages/studio/tokens.module.css` unless noted. All **settled**.

| | Desktop | Phone (under 48rem wide) |
| --- | --- | --- |
| Type | 12 times and counts, 13 around the work, 15 the work, 17 and 20 titles | 12, 14, 16, and Pi's titles |
| Weight | 400 text, 500 names and buttons, 600 titles | the same |
| Controls | 28 or 32 high, icon 16 | 44 to press, at least 36 high, icon 20–24 |
| Two-line row (Home, a project) | 52 high, padding 9 by 12, gap 12 | 60 high, padding 9 by 8 |
| Sidebar row | 30 high, 4 to the next | 38 high |
| Corners | 8 control or row, 14 card, pane or picture, 20 message field | the same |
| Gaps | 8 between panes, 6–8 between buttons, 24 before a group (20 and 28 remain in places) | the same, 12 at both sides of every view |

- **Spacing** is 2, 4, 6, 8, 12, 16, 24 or 32, using Elanor's `--semantic-dimension-space-…` where it exists. **Tung**, 29 December: "follow
  the design system, spacing preset, don't use one-off spacing values". So an offset is worked out from tokens and named sizes, and room Pi adds is
  taken away where Pi adds it, never cancelled with a number. Any other number needs a
  comment beside or right above it with the reason, or `test/apart.ts` fails. 1 is for hairlines. Based on
  [this idea](https://x.com/code_bucks_98/status/2136065138960822563) Tung sent; the 6 is **ours**.
- **Colour has meaning:** **amber** waits on the person, **blue** is links, focus and what is on, **red** deletes or failed. The rest is
  background, panes, ink, and second ink for quiet lines, times and headings. Borders are one hairline.
- **Git states** use GitHub's icons and colours: purple merged, green open pull request (`worktrees/git-signs.tsx`). Nothing else uses them.
  **Tung:** a check mark is "too generic. Use git branch ones with color. Like purple for merged".
- **Contrast:** **Tung** asked for more on Send's arrow, so check yours. Amber text on its tint is `#965608` in light mode, at least 4.5 to 1
  (**ours**).
- **Creatures** stand for sessions only, and a session's is the same everywhere. Alfred is the butler Tung chose. Home's icon is Pi's mark:
  "I like the pie icon".

## Behaviour

- **List:** summary first. Long lists end with "Show more". For long output, show what went wrong first, about 12 lines, then "Show all" on
  the page itself (**ours**).
- **Ours:** a walking creature means work is going on. Don't add a second sign.
- **List:** show one skeleton in the page's shape, or nothing until it is ready. Never "empty" while loading.
- **Nothing jumps.** **List:** don't make text bolder when selected. **Ours:** reserve space for what is still loading, and keep a list still
  while a finger or pointer is on it.
- **Motion:** only the thing just used moves. **Tung:** "one transitioned element is enough". `--studio-quick` 160ms for a state, about 250ms
  for a sheet or a move between pages, `--studio-glide` 380ms for a move within a page, none with `prefers-reduced-motion`. The new page shows
  at once and nothing fades in: he noticed "a noticeable delay … the snappiness of the app".
- **Pressing a row** opens its result, such as the last run's session, or its sheet if there is none. What unfolds stays where it was
  pressed, under a chevron that turns down (**ours**).
- **A sheet** is Pi's `RowSheet`: name and state, key facts, **one** full-width button for the next step, rows with icons for the rest,
  delete last and red. The button stays visible.
- **List:** no sheet over a sheet. Close the first, then open the next in `onClose`, also for a question (`worktrees/goes.tsx`). `RowSheet` and
  `ConfirmSheet` work with Back by themselves; `SheetFrame` needs `useSheet`.
- **A form** is Pi's rows (`SwitchRow`, `ValueRow`), with at most one short line under a label. Save shows once something changed.
- **Done** (**ours**): if a press leaves nothing to see, show a word and **Undo** in the page's bar for seven seconds. On a phone the page's
  name makes way for it. The sign of an error there is in the middle of all its lines (**Tung**), however many (`replies/done.tsx`).
- **An error** is always Pi's `ErrorLine`, which Studio draws the same everywhere: a thin red sign and the words in ink
  (`studio/parts.module.css`). Never style your own. It says what went wrong and what to do, and stands under what failed. Where a new
  line would move things, as above the message box, it goes in the page's bar (`replies/done.tsx`).
- **A program's own words** (git, gh) are for the agent, never for a person: say it in a few plain ones and let a press send the rest
  (`worktrees/pill.ts`, `forAgent`).
- **Stuck, but one press clears it:** no error. The button itself says so in amber, then what a press does: "Conflicts with main | Fix it"
  (`replies/pills.tsx`).
- **An offer** (**ours**) shows once, where it would have helped: a quiet line under the message box with a cross (`notify/offer.tsx`).

## The chat

- **Tung:** "I like how ampcode handles the messaging and agent to agent messages. I like a calm, quiet chat with the ability to show the
  detail if needed." The chat has two voices: his messages and the answers.
- **Scheduled work is quiet:** one line with its name and time. If it found nothing, it takes no space and nothing moves. **Tung:** "Do
  schedule quietly"; "This is the noise I mentioned. Don't want that."
- **Tung:** Pi's **Detail level** alone controls how much shows: quiet at 1 and 2, everything at 3 and 4. Studio decides; plugins only mark
  what they draw (Studio's README, "For other plugins").
- **What belongs together stands together** (**Tung**, of an answer under the report it is about: "is this too much spacing?"): 8 between them, not
  the room between two messages.
- **Threads in a chat** (**Tung** chose it from Claude's Projects): a thread's line is the quiet one, small, grey and set in. What is said keeps the
  whole width. A curve says which way the work went: from a report down to the words about it, from what was done down to the threads it began.
- **A quiet line** is one row, all grey: icon 16, text cut with "…", action at the end, 28 high, 36 to the next. Never several lines. A press
  unfolds it. Several in a row become "4 updates" (`studio/quiet.tsx`).
- **What needs him** (question, approval, failure) always shows. A decision is an amber card: the question in 500, a sentence or two, the
  recommended answer first as the main button with a short reason, the others beside it. Once answered it is a quiet line. Always use Pi's
  requests, never your own list.
- **Pictures** are at most a third of a phone's screen high (**Tung:** "should have a max height for image") and 18rem, up to three side by
  side, corner 14. We only add the words "Before" and "After". A press opens Pi's viewer (`visuals/shown.tsx`).
- **Long code lines** wrap, never scroll sideways (**ours**).

## Phone first

- He uses a phone (Safari and Chrome), light and dark. **Settled:** 390–420px wide, nothing scrolls sideways.
- Everything is at least 44px to press. A row is one press; the rest is behind one "…" that opens a sheet, including what a desktop shows on
  hover.
- **Tung:** "Tap for default behavior, hold for the secondary one." A hold is 450ms, with a small sign, and does nothing if the finger leaves.
  "Hold the project line to go straight into the convo. Tap goes to project home".

**Speaking**

- **The most common action is the one ink button**, where Send always is, and nothing waits after it. **Tung**, on dictation: "most of the time
  I don't review the message. So the send button should be the primary action … just send it, and the server will process it … a stop button
  and a send button next to each other on the right."
- **Speaking comes first** wherever a person answers. **Tung:** "Dictation is the main way of input we have while working with the agent, so we
  need to prioritize that." On a phone, the menu for selected text has at most five icons, and only the first has a word.
- **Voice mode** (**Tung**, 28 December): one microphone, "tap" dictates, "hold" talks. While on, it is a thin ink waveform that moves only with
  sound, without glow or colour. It never takes over the message box.

**The bar at the bottom** (46px)

- **Tung chose** thin icons, all quiet, the current one in ink: "Thin and nothing else". No background, no colour, no movement. We tried pixel
  characters; they were "kinda distracting". He sees and taps a new idea for the bar before it is built.
- **It stays in a chat too.** Hiding it there failed: "No it's bad. Content shifting. Remove that idea." No strip or divider either: "it's just
  weird".
- It is Pi's. Don't add things there.

**The message box**

- The row under the field is one line. A plugin shows only its icon there, with words only if there is room (`worktrees/button.module.css`).
- **With the keyboard up**, show only the field and its text. **Tung:** an icon while writing "is not helpful and takes space".
- **At rest it is a small pill.** **Tung:** "the vertical space is limited … just show the keyboard icon and the microphone icon on the right,
  and the replies on the left". "Keep the input like normal when it has text". "Limiting state of ui we need. Keep it lean". See Studio's
  README, "The foot of a phone's chat".
- **Hidden things must be reachable**, and Back closes them. **Tung:** "Make sure there is no dead end." A setting for all chats goes in
  Preferences, not a session's menu: "it should be global, no?"
- **Follow the phone's keyboard, never guess ahead of it.** Moving the box early hid it on his iPhone: "I cannot input at all".
- **The button to the chat's end** is round, in the bottom row, left of the pill, with the same height and background, 8 apart, and a blue dot for
  an unseen answer. Text fades out under the row.

## A polish pass

1. **Remove something** (**list**): a word, a border or a part. Remove its code, styles, state and tests too.
2. Take screenshots. Compare yours with `packages/studio`'s at the same size.
3. Can a new person tell in three seconds what this is and what to press? If not, cut before you decorate.
4. Measure edges and centres with `getBoundingClientRect`. Check your CSS for spacing off the scale.
5. Try real content: two lines, 1,400 characters, nothing, twenty rows, an error.
6. Check every state: hover, keyboard focus, pressed, disabled, working, done.
7. Check phone and desktop, light and dark, with and without Studio.
8. Add a test that fails without your fix.

**List:** for a large redesign, first show Tung two or three really different drafts as pictures. Build the one he picks.

Screenshots come from the package's browser test (`AGENTS.md`, Browser tests). See `packages/notify/test/browser.test.ts`: `<NAME>_SHOTS` sets the
folder, `<NAME>_BESIDE=studio` adds other plugins. Show him phone views at double resolution, and a film if something moves (`film` on the rig,
`docs/walk.md`). **He judges from pictures**, so look at each at full size first.
