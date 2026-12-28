# How our plugins stand to Pi, and to each other

Read [`pi-core.md`](pi-core.md) first: what Pi has already. This says who owns what here, what one plugin may use of another, and
what we found on 25 December 2026 when all of it was held against Pi 1.10.0. Change it with the code.

## Who owns what

One concern each. Something that belongs to another's concern is built there.

| Plugin | Its concern | Not its concern |
| --- | --- | --- |
| Assistants | The person's assistants, called from every page: what they are told and remember, what they may do, and the sessions they look after | A piece of work with parts (Coordinator); a clock (Automation) |
| Claude Agent | Claude through this machine's Claude Code, as a model provider | Which model a job takes |
| Coordinator | One conversation that hands work to threads, and their list. Mario Zechner's, copied: its README says from which commit | What a session is; worktrees |
| Dictation | All speaking with Pi, by one microphone: speech into the message field, sent from there if asked by Pi's own Send, and into every field for longer words; and voice mode, a talk with the agent (Mario Zechner's, copied: its README says from which commit) | Other ways to send |
| Drive (off since 28 Dec 2026: the skill `proof` does it) | Running a project's app apart from everything else, and using it as a person does | What a run proves, and what is done about it |
| Limits | That whatever an agent waits for has an end | How long a job should take |
| Next | The one thing to press next | What a button does |
| Notes | Which notes of the person's vault stand at a place, and how agents treat them | Writing notes (Obsidian); text made in Pi (Pi's documents) |
| Notify | What reaches the phone, and when | |
| Replies | The best next step for the person: words to say, or something a press does | What a session is: whoever knows says so |
| Selection | What is done with words selected in a chat | |
| Studio | The look, the way around, Home's list, and how calm a chat is | What any other plugin's lines mean, or what it has for Home |
| Titles | A session's name | |
| Tutor | Topics, levels and lessons | |
| Visuals | An answer that is drawn | Where next steps go |
| Web | What an agent looks up outside: searching, reading a page, whose words those are | Research of many steps; what an answer makes of it |
| Worktrees | A session's own copy of the files, and its way back to main | The row its button stands in |

## What one may use of another

All of it, with how, stands under "For other plugins" in the owner's README. Nothing else is used: `test/apart.ts` sees to it.

| Owner | Offers | Used by |
| --- | --- | --- |
| Replies | `SessionLines`, `SessionActions` with `PillAction`, `ArchiveHolds` (Assistants, Coordinator and Worktrees say what stays out of the Archive), `OffAtFirst`, `AnswerOffers` to give to; `data-tung-next-steps`, `--replies-row` on the page | Worktrees, Tutor, Visuals; Studio |
| Studio | `homeRows` to give to: rows for Home; `SessionFace`, a session's creature; `sessionSign`, a sign after its name (Worktrees); `data-studio-asks` for a question outside a chat; `data-studio-ends`, `data-studio-rests` and `data-studio-chat` for the row at a chat's foot | Tutor and Coordinator give rows; Coordinator uses the next two; it, Tutor and Worktrees use `data-studio-ends`; Dictation, Replies, Limits, Notify and Coordinator stand in the row |
| Studio | `ownFace`: a face for a session a plugin keeps for one thing; an `id` that ends in `.every-page` for what stands beside the person; `ownActs`: which acts of a session's menu fit | Assistants |
| Notify | `SpeaksTo`: sessions whose agent speaks to a person by itself | Assistants |
| Dictation | `BeginDictation`: a button that begins one with a quote | Selection |
| Next | `data-next-from`: where the arrow begins | Replies |
| Drive | `find`, `start`, `use`, `record`, `stop`; its agent tools | Nobody yet |

**Who needs to know, owns the registry; who knows, gives to it.** So nobody asks whether another is there, and an update of one
doesn't stop the other: while the owner is off, what was given lies unread.

**The same file in several packages**, as a plugin's build takes nothing from beside it: `cheap.ts` and `turns.ts` (Replies, Titles,
Next), `where.ts` (Worktrees, Drive), `done.tsx` (Replies, Studio,
Coordinator). Change all, a test
compares them. A shared folder would need all plugins in one source, and so a change to every `package.json` and a restart.

## By package, worst first

**Doubled**: Pi or another of ours has it. **Fought**: it worked against a part of Pi's. **Reached**: it knew another's inside.

| Package | What was found | What it is now |
| --- | --- | --- |
| Replies | **Reached** into Worktrees' contract, and read Visuals' language by itself | Owns three registries; names nobody |
| Replies, Visuals | An answer's own next steps could show nowhere | They leave the answer only where Replies shows them, or where the person turned replies off |
| Studio | Held the queue, which is no look | Pi's own queue |
| Studio | **Reached:** named classes of five of ours | One documented mark, `data-studio-ends` |
| Studio | **Fought:** "New" left out what other plugins offer there; a phone's tabs, senders' names and words lost some of Pi's | Offers what Pi's do, in Pi's translated words |
| Worktrees | **Doubled** Pi's place for a project's settings by tables of its own | A thing in the project's Settings; the switch under the field is the short way to it |
| Worktrees, Studio | Both laid out the row under the message field | Studio does |
| Worktrees | A copy could be cleared away under a working agent; its sheet spoke to a subagent | Neither |
| Titles, Next, Replies | **Doubled:** finding a cheap model, three times | One file |
| Next | Asked and paid again for the same answer; could point at Allow or Delete in a request | Three times at most; never into a request |
| Tutor | **Reached:** hid Replies by its attribute, while a model was still paid for; its note keeper spoke as the person, so the phone rang | Says that replies are off at first there; the keeper speaks as Tutor |
| Visuals | **Doubled** Pi's storage on a device | Pi's own, for each person |
| Selection | Quoting a file's chip lost its path | Whole path |

## Left as it is, and why

Doubled or fought on purpose. Look here again when Pi changes.

- **Rows of a chat are hidden by Studio** (`studio/quiet-rows.ts`), by keys and attributes Pi promises nobody. Pi has no way to say "this turn
  is quiet". A test names every one of them that a new Pi no longer has; until it is mended, everything simply shows.
- **Studio styles Pi's parts by their class names.** Tokens carry colours, type and corners, but not height, edge and spacing.
  `studio/test/names.test.ts` finds each name in Pi's sources; `PI_ROAM_AT=<folder>` tries another version before he updates.
- **Pi's Home isn't reached with Studio on.** Studio's Home stands in for it, as Tung wants; "Show me around" is on it, the apps are in the bar.
- **A tutor's place is left out of the sidebar by style.** Pi has no "don't list".
- **Who turned Replies off** is in a table and not a mark of Pi's: marks are private to a person, and the server has to know.
- **Titles repeats Pi's rule for a first name**, to know which names are still Pi's. A test compares the two.
- **Studio's Home knows whose a session is by its place's plugin**, not by what the place opens with: Tutor's older places don't say.
- **A small model is chosen by price**, as Pi has no setting for one.
- **Studio's Home isn't Pi's `HomeParts`.** That takes one tile, without a word of what waits. So Studio has a contract of its own (`homeRows`), and
  the tiles stay for a Pi without Studio.
- **A document or board stands on Home by when it was made**, as Pi doesn't note when one is changed.
- **Web starts programs by `node:child_process`**, not through a machine's `ExecutionEnv`: they are parts of the plugin on Pi's own machine, need an
  empty environment and Node's permission flags, and are no command of a session.
- **Web has the rule of whose session it is twice**, from Claude Agent's `whose.ts`: both use a sign-in that is one person's. A test compares them.
- **Coordinator is an app with places and a list of its own.** Studio's Home shows each as one row, and a thread of it that asks, not one at
  work or done. Its places are left out of Coding's sidebar by style, as Tutor's.
- **What a thread asks stands over the coordinator's message box** in an element Coordinator puts there itself: Pi has no place for it.

## What was taken out

- **Prove** (`packages/prove`), 27 December 2026: one prompt after each change that had a fresh agent try it. It took long and he wants things
  quick; a line in AGENTS.md asks for it where it matters. To go back: 9aa4738.
- **Tour** (`packages/tour`), 27 December 2026: a large change explained as a few steps, in a pane beside the chat. An agent explains a
  change when asked. To go back: 18df786. With it went the pill "Take a tour" over the message box.
- **Queue** (`packages/queue`), 26 December 2026: Send held to queue, and what waits as lines over the message field, to change, move or send now.
  Pi has it: Alt+Enter or Send's menu, and Edit and Cancel in the chat. To go back: a2236ae.
- **Tasks** (`packages/tasks`), 26 December 2026: one conversation for a whole project, which split its work off to sessions. A project has
  several, and Mario Zechner's Coordinator does it better, with several people in mind. A project is Pi's own again. To go back: 6ef7d3d.
  With it went what only it used: Worktrees' `begin` and `land`, Limits' rules, Notify's `Origins`, Studio's `SessionFace`.
- **Automations** (`packages/automations`), 26 December 2026: prompts that run at their times. Nobody made one. To go back: 5d7bc93. With it
  went what only it used: Studio's marks for a quiet turn, and what a row of Home said of a session.
- **Checks and Proof** (`packages/checks`), 26 December 2026: a panel and records for what one prompt does. To go back: 7157328,
  the last commit that has all of it; it came with cf23894, e1c6d69, b520ffe and 7157328.

## What Pi would have to offer

An entry that says "this turn is quiet"; leaving a row out of the sidebar; a place above the message field; a small
model for small jobs; `detail` exported. Each would let us take code out.
