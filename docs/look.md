# How the app should look

For a session that draws or polishes a screen. Whose word a rule is:

- **Tung:** his own words or his choice. It wins over everything else here.
- **Settled:** shipped after a remark of his; he saw it and didn't object.
- **List:** from [what one designer corrected 7,000 times](https://x.com/gwevans6/status/2135441238375489556) in screens made by
  AI. Tung sent it.
- **Ours:** a conclusion; change it for a good reason. No mark: how it is today. On what isn't here, decide and say so.

The look is `packages/studio`, laid over Pi by Elanor's tokens. **Never copy its values into a plugin:** use Elanor's
(`--semantic-…`) and Pi's own parts, and your screen gets the look with Studio on and Pi's own without. Check both.

## What he wants

- **Tung:** "something minimal, simple, no brainer to navigate and understand, then beautiful". In that order.
- **Tung:** "I like the level of polish from Rex" (the terminal app by Superlogical). "Make me wow", "refreshing", "more modern".
- **Tung:** "respect the primitive … elevate other plugins as well". "Consistent and unified look for everything." No second
  feature beside one Pi has.
- **Tung:** a bar is for "quick switching to what matters"; what is seldom needed goes out of the way. A part shows only what
  belongs to it.

| Tung said | So |
| --- | --- |
| "doesn't feel [like it] belong[s]" (a button beside others) | The shape, size and quiet ink of what stands beside it |
| "unbalanced", "unify"; "ratio of icon to the element" | One size of icon and button in a bar, equal room on opposite sides |
| "not aligned?", "are these center aligned" (1px off) | He sees one pixel. Measure middles, and hold them with a test |
| "unbalanced and tight" (a two-line text on the next one) | The same room above and below each part, a hairline between two parts of one box |
| "the input and spacing around it looks ugly" (a field in a row) | It reads as its value at the row's end; a field only when pointed at or written in |
| "it leaves a big gap from the lock to the three dots icon" | A sign that says something of a name stands right after it. Only what is at the row's end gives way to the dots, and nothing else moves |
| "Dont need the conversation title. Even the avatar maybe … Open button probably dont need. Chevron right is enough" | One line and a chevron, the whole row the press |
| "message and action look the same" (Archived, Undo) | What happened is second ink, 400. What can be pressed beside it is ink, 500, 16 away, with no ground of its own: a box in a box was "ugly, spacing padding is off" to him. In the note it is one pill, 44 high, 20 at both ends, a hairline between the two (`replies/done.module.css`) |
| "Archive should be an action, not a prompt." | What can simply be done is done by the press, with a sign of its own. Words for the agent have the send arrow |
| "On mobile, when you are in a thread, how do you perform an action like Archive? … like a dead end." | What can be done with what is open is done from its own name, by the menu Pi has for its row |
| "The home screen, I think right now it's focused too much on coding" | What is there in all of Pi, by what it wants of him. The message box stays on top, "more balanced" |

## Words

- **List:** delete every word a person can act without. **Tung:** no label for what is plain already. **Ours:** if it needs
  explaining, cut it.
- **List:** each fact once on a page, and one term for one thing on every screen.
- **List:** a button names the exact action, "Create topic" and never "Submit". One to three words, a verb first.
- **List:** plain, literal words: no slogan, no "X, not Y", no small capitals over a title.
- No jargon, no exclamation marks, no "successfully". A hint is one short line or none.
- **Tung, over the list:** short facts in one quiet line are joined by " · ".

## Less

- One thing on a screen stands out, and one main button, in ink. All else is quiet.
- **List:** no count, time or figure that nobody acts on. Those of a session (its cost, how full it is) are a press away
  (**ours**).
- **List:** the fewest edges, never one box in another, no colored edge at the left. A list row has no edge of its own. A **card**
  is only for what waits on him.
- **List:** a badge for the exception only, an icon or a dot and a word or two beside the thing. How something ended is words in
  its quiet line (**ours**).
- **List:** no glow, gradient, sparkle or sign that only decorates. **Tung, over the list:** the aurora on New session and the
  creatures stay, and add none beside them.
- **List** ([part 2](https://x.com/gkurttech/status/2136422260567314558), Tung sent it): no dot beside words that say it already, no arrow
  or other odd character in a sentence, no made-up number, no scrollbar where nothing has to scroll.
- **List:** a part that doesn't apply isn't there. An empty page says in one line what will be here, with one button if he can
  begin something. No row of disabled buttons.
- Icons are Pi's own from `/v1/web`, `--semantic-color-icon-secondary`. No emoji. They stand alone in the phone's bar (**Tung:**
  "remove the text … compact"); elsewhere an action has its word.
- **Tung**, 27 December: "Make all icon thin follow the new icons of the bar." Studio draws Pi's thin by itself (`studio/thin.mjs`); one of your own is 24 by 24 in
  lines of 1.35 with round ends, nothing filled. **Ours:** an app has one sign, the same in the bar, on Home and in its list.

## Where things stand

- **List:** close together what belongs together, more room before the next group. A control stands beside what it changes.
- **A list row:** mark or icon, name (500, one line, cut with …), one quiet line of what it is at, the time at the end. Under the
  pointer it lights up, and its actions take the time's place. One that does something is ink with a grey sign. **Tung:** no
  button where the whole row can be pressed: a chevron is enough.
- Rows and headings line up: text on text, icon over icon. Without a box a row's words begin under the page's name and light up 12
  past them; in a box, 12 further in (**ours**).
- **Tung**, of a page's name in a row of its own under an empty bar: "we don't use the title bar enough. It's just a waste of space."
  "Not too dense, but not too loose either." So on a phone **the bar has the name** of what is shown, 16 and 600, a chevron before it that
  leads back, and at its end the one thing begun there, a "+" in ink. The page begins right under it, 8 to a row and 16 to words, and has no second
  row for either. An empty page has the button in words, and the bar none.
- **On a desktop** an app's own page is called over its list, 20 and 600, its one button at that line's end, as the bar has the apps
  there. What is opened in it, a topic or a coordinator, has its name in the bar, behind a chevron (`tutor/page-head.tsx`, `tutor/tutor-bar.tsx`).
- **A chat** begins 8 under its pane's edge, and with a message's own room (`studio/places.module.css`).
- **Tung:** "I don't need every app to look the same. The app should be designed the way its functionality is behaving. But something should
  be consistent." So the **frame** is one everywhere: the bar, edges, heights, type, colours, the way back, where time and actions stand. What is
  **in** it comes from what the app does: Tutor's row has the ring of its skills, Coordinator's its threads at work, walking. Before a new
  screen, ask what a person comes there to see, and give that the room; a plain row with an icon is only for what has nothing more to say.
- **Tutor's topic** is a path (**Tung** chose it of three drafts): skills in learning order, a dot filled as far as each is, amber where a review is due, the one
  main button at the skill he is on, and the page opens there.
- **An app's list** (**ours**): 16 under the name's line on a desktop, a sign of 33, name, quiet line, time, the last active first. Tutor's and
  Coordinator's are measured against each other (`studio/test/pages.test.ts`): a new app with a list goes in there, as Coordinator, left
  out, stood 14 too low.
- **Tung:** two buttons side by side are a pair, 8 between them, on a phone too: "Why is there so big space between the stop and
  the send button now?" Each still has 44 to press, by reaching out at its other side.
- The other answer beside the main button is ink of its height and type; blue would be a link (**ours**).
- **Settled:** what is laid over a pane covers all of it. A pane keeps its layers to itself (`isolation`), never a bigger number.

## Values

From `packages/studio/tokens.module.css` unless said. **Settled**, all of it.

| | Desktop | Phone (under 48rem wide) |
| --- | --- | --- |
| Type | 12 a time or count, 13 around the work, 15 the work, 17 and 20 titles | 12, 14, 16, and Pi's titles |
| Weight | 400 words, 500 what is named or pressed, 600 a title | the same |
| Controls | 28 or 32 high, icon 16 | 44 to press, at least 36 high, icon 20–24 |
| A row with two lines (Home, a project) | 52 high, padding 9 by 12, gap 12 | 60 high, padding 9 by 8 |
| A sidebar row | 30 high, 4 to the next | 38 high |
| Corners | 8 a control or row, 14 a card, pane or picture, 20 the message field | the same |
| Gaps | 8 between panes, 6–8 between buttons, 24 before a new group (20 and 28 still stand in places) | the same, 12 at both sides of every view, as the person's sign in the bar |

- **Spacing:** every padding, gap and margin is 2, 4, 6, 8, 12, 16, 24 or 32, by Elanor's `--semantic-dimension-space-…` where it
  has one. Any other number has its reason in a comment beside or right over it, or `test/apart.ts` fails; 1 is a hairline's. Tung sent [the
  idea](https://x.com/code_bucks_98/status/2136065138960822563). **Ours** is the 6: Elanor has it as its small padding and a
  control's gap. A reason is a height that has to come out, as the 9 of a row 52 high.
- **Colour** means something: **amber** waits on the person, **blue** is links, focus and what is on, **red** deletes or failed.
  The rest is a ground, panes on it, ink, and second ink for lines under a name, times and headings. Edges are one hairline.
- **Tung**, of a check mark for work that is out: "too generic. Use git branch ones with color. Like purple for merged". So git's own states have
  GitHub's signs and colours, purple merged and green an open pull request (`worktrees/git-signs.tsx`), and nothing else has them.
- **Contrast:** **Tung** asked for more on Send's arrow: check yours. Amber words on their tint are `#965608` in the light, 4.5 to
  1 at least (**ours**).
- **Creatures** stand for sessions and nothing else, everywhere the same one. Alfred, whose session is one of a kind, is the butler Tung chose. **Tung:** Home's sign is Pi's mark, "I
  like the pie icon".

## How it behaves

- **List:** the summary first; a long list ends with "Show more". Of long output what went wrong comes first, about 12 lines, then
  "Show all" on the page itself, with no window of its own to scroll (**ours**).
- **Ours:** a creature that walks says that work goes on: no second sign of it in its row.
- **List:** one skeleton, shaped as the page will be, or nothing until it is whole; never "empty" while it loads.
- **Nothing jumps.** **List:** nothing gets bolder by being chosen, as that moves the line. **Ours:** what is still being made has
  its room from the first moment, and a list holds still while a finger or the pointer is at it.
- **Motion:** **Tung** wanted sheets and menus to move, and "one transitioned element is enough": only the thing just used moves.
  `--studio-quick` 160ms for a state, about 250ms for a sheet or what goes from one page to the next, `--studio-glide` 380ms for what goes
  somewhere on a page that stays, nothing with `prefers-reduced-motion`. **Tung**, 27 December: "a noticeable delay … the
  snappiness of the app": the new page is there first, whole, and nothing fades in that was there before.
- **A press on a row** opens what came of it, such as its last run's session; with nothing yet, its sheet. What unfolds stays
  where it was pressed, under a chevron that turns down (**ours**).
- **A sheet** is Pi's `RowSheet`: name and state, what there is to know, **one** full-width button for the next step, rows with
  icons for the rest, what deletes last and red. The button stays in sight however long the text.
- **List:** no sheet opens another over it. The first closes, and once it has gone (`onClose`) the next opens, a question too
  (`worktrees/goes.tsx`). Pi's `RowSheet` and `ConfirmSheet` are steps of the page's history by themselves; a `SheetFrame` is
  one only by `useSheet`, else Back leaves the page under it.
- **A form** is Pi's rows (`SwitchRow`, `ValueRow`), one short line under a label at most. Save shows once something changed.
- **Done** (**ours**): where a press leaves nothing to see, a word and **Undo** in the page's bar for seven seconds; on a
  phone the name gives way meanwhile, so that it covers no words (`replies/done.tsx`).
- **An error** is Pi's `ErrorLine` where it happened: what went wrong and what to do.
- **An offer** (**ours**) is made once, where it would have helped: a quiet line under the message box with a cross
  (`notify/offer.tsx`).

## The chat

- **Tung:** "I like how ampcode handles the messaging and agent to agent messages. I like a calm, quiet chat with the ability to
  show the detail if needed." Two voices are in it: what he wrote and the answer.
- **Tung:** "Do schedule quietly"; "This is the noise I mentioned. Don't want that", of a run that found nothing, down to its "All
  fine." What runs by itself is one line with its name and the time. What brings him nothing takes no room at all, and nothing
  moves meanwhile.
- **Tung:** how much shows is Pi's own **Detail level** and nothing beside it: quiet at 1 and 2, all of it at 3 and 4. Studio
  alone decides; a plugin only marks what it draws (Studio's README, "For other plugins").
- **A quiet line** is one row: icon 16, words, action at the end, all grey, a long name cut with "…", 28 high and 36 to the next.
  **Tung** circled one that stood in three. A press unfolds it, several in a row are one, "4 updates" (`studio/quiet.tsx`).
- **What needs him**, a question, an approval or a failure, always shows. A decision is a card in amber: the question 500, a
  sentence or two, the recommended answer first as the main button with half a line why, the others beside it. Answered, it is a
  quiet line. It is one of Pi's requests, never a list of your own.
- **A picture** is at most a third of a phone's screen high (**Tung:** "should have a max height for image") and 18rem, three side
  by side at most, corner 14, "Before" and "After" the only words we add. A press shows it large in Pi's viewer
  (`visuals/shown.tsx`).
- **Code** too long for a line goes on under itself, never sideways (**ours**).

## Phone first

- He looks at it on a phone (Safari and Chrome), in light and dark. **Settled:** 390–420px wide, nothing scrolls sideways.
- 44px to press, also in what opens over the page. A row is one press; the rest is behind one "…", which opens a sheet. What a
  desktop shows under the pointer is in it.
- **Tung**, of dictation: "we should have a second button like a send button, because most of the time I don't review the message.
  So the send button should be the primary action … just send it, and the server will process it … a stop button and a send button
  next to each other on the right. That will be faster." What he does most is the one ink button, where Send always is, and
  nothing is waited for after it.
- **Tung**, 28 December, of voice mode: one microphone, "tap" dictates and "hold" talks. It must not look like a microphone, so it is a waveform, thin, in
  ink, that moves a little and only with sound; no glow or colour of its own. It never takes the message box: he writes and sends meanwhile.
- **Tung**, of the menu at selected words: "Reply with Dictation: having the dictation turned on right away, it will be quicker.
  Dictation is the main way of input we have while working with the agent, so we need to prioritize that." Speaking comes first
  wherever a person answers. **Tung, over the list:** that menu has five signs at most on a phone, and only the first has a word.
- **Tung:** "Tap for default behavior, hold for the secondary one." A hold is 450ms, with a small sign while it is held, and
  nothing is done when the finger leaves it. "Hold the project line to go straight into the convo. Tap
  goes to project home".
- **The bar at the foot, Tung chose it** (27 December, after a day of tries): thin icons of one hand, all quiet, the one shown in ink. "Thin and nothing
  else": no ground behind it, no colour, nothing moves. Before that each app was a pixel character, hanging from the page or looking over an edge, in colour
  when shown: fun to try, and "kinda distracting" under a chat. An idea for the bar changes the bar alone, and he sees it, to tap, before it is built.
- **Tung**, 27 December, of all of it: "My attention is limited. I want to protect my attention, so I want calmer. Everything calmer." So nothing moves by
  itself where one reads, colour is for what is on and what needs him, and a row that can go, goes.
- **The bar at the foot stays where it is, in a chat too.** It was taken out of the chat for a day's try, as "it's get crowded", with a sign in the chat's
  row to call it up: "No it's bad. Content shifting. Remove that idea." What comes and goes at an edge moves what is read. Nor does it get a strip in front of
  it, for them to look over: "right now we have a divider … it's just weird". One colour from edge to edge.
- The bar at the foot (46px) is Pi's: put nothing there. The row under the field is one line, however long a name in it (**Tung**
  sent a picture of it in two): what a plugin has there is its icon alone, its words only where the row has room
  (`worktrees/button.module.css`).
- **Tung:** an icon while writing "is not helpful and takes space". With the keyboard up only the field and what is written show.
- **Tung**, of a chat: "the vertical space is limited … just show the keyboard icon and the microphone icon on the right, and the
  replies on the left", and of the line under the box: "just about not showing it, and having a way to show it when we need it.
  Make sure there is no dead end." What is put out of sight can be had back, and Back closes it. Of a list of it under
  the session's name: "let's remove them. Just keep the toggle". What holds for every chat is set in Preferences, never in one
  session's menu: "it should be global, no?" And of the box opening from its sign: "feel like not as smooth as just showing the
  input always". Moving it before the keyboard is there hid it on his iPhone ("I cannot input at all"): follow what the phone says,
  never guess ahead of it.
  And: "Keep the input like normal when it has text", "Limiting state of ui we need. Keep it lean": a pill when empty, else the box.
  (Studio's README, "The foot of a phone's chat").
- **Tung**, of another app's chat: "Look at the scroll down chat button". The way to the chat's end is round and one of the foot's row, left of the
  pill, as high and on the same ground, 8 between, a blue dot for an answer not seen yet; the words fade out under the row.

## A polish pass

1. **Take something away.** Before you show a screen, look at it once more and remove a word, an edge or a part (**list**). What
   it leaves behind in code goes too: its texts, styles, state and tests.
2. Take the screenshots, below. Put yours beside `packages/studio`'s at the same size and look for what doesn't belong.
3. Can someone new tell in three seconds what this is and what to press? If not, cut before you decorate.
4. Edges and middles: measure with `getBoundingClientRect`, don't trust the eye. Look through your CSS for spacing off the scale.
5. Try it with real, long content: two lines, 1,400 characters, no content, twenty rows, an error.
6. Each state: hover, focus by keyboard, pressed, disabled, working, done.
7. Phone and desktop, light and dark, with Studio and without.
8. Hold what you fixed with a test that fails without it.

**List:** a large redesign begins with two or three really different drafts, as pictures, and Tung's choice. Only then is it
built.

Screenshots come from the package's browser test (`AGENTS.md`, Browser tests), as `packages/notify/test/browser.test.ts` takes
them: a folder by a variable of its own, and other plugins beside it by a second (`<NAME>_SHOTS`, `<NAME>_BESIDE=studio`). For what he
is shown, a phone's view at twice the pixels, and a film where something moves (`film` on the rig, `docs/walk.md`). **He judges from
pictures:** look at every one yourself first, at full size.
