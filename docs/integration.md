# How our plugins fit together

Read [`pi-core.md`](pi-core.md) first for what Pi already has. This file says which plugin owns what, and what one may use from another.
Update it with the code.

## Who owns what

One concern each. Build a feature in the plugin that owns it.

| Plugin | Owns | Doesn't own |
| --- | --- | --- |
| Assistants | Personal assistants: what they know, may do, and which sessions they look after | Work split into parts (Coordinator); schedules (Automation) |
| Claude Agent | Claude through this machine's Claude Code | Which model a job uses |
| Coffee | Tung's home coffee: beans, recipes, brews and the next change | Coffee as a business; his notes (it reads none) |
| Comments | Threads at a place in a page or document, and who is asked in them | Changing the page (its agent does); what a stranger sees (Links) |
| Coordinator | One chat that hands work to threads, and their list. From Mario Zechner; its README names the commit | What a session is; worktrees |
| Dictation | All speech with Pi: dictation in every long text field, sending it, and voice mode (from Mario Zechner) | Other ways to send |
| Limits | An end to everything an agent waits for | How long a job should take |
| Links | What a stranger with a link may see | Who has a role (Pi's Share); what a page looks like |
| Next | The one thing to press next | What a button does |
| Notes | Which vault notes belong to a place, and how agents treat them | Writing notes (Obsidian); Pi's documents |
| Notify | What reaches the phone, and when | |
| Orbs | A session's Amp Orb: starting it, reaching it, letting it sleep, putting it away | Worktrees, pushing, and what the agent does there |
| Page bar | The row of icons on an open page: how it looks, copy, download, its link | What a thing can do (its tab's menu, Studio); what a tool of another's means |
| Replies | The best next step: words or an action | What a session is; plugins that know tell it |
| Scratch | Short-lived things handed from one of your devices to another | Notes; Pi's documents and files |
| Selection | What you can do with selected chat text | |
| Studio | The look, navigation, Home's list, and how calm a chat is | What other plugins' lines or Home rows mean |
| Titles | Short words for the agent's work: a session's name, and what each run of steps did | How a chat's rows look (Studio) |
| Tutor | Topics, levels and lessons | |
| Visuals | Drawn answers | Where next steps go |
| Web | Searching and reading the web, and whose words those are | Multi-step research; what an answer does with it |
| Worktrees | A session's copy of the files, and getting work back to main | The row its button is in |

## What one may use from another

Only what the owner's README lists under "For other plugins". `test/apart.ts` checks this.

| Owner | Offers | Used by |
| --- | --- | --- |
| Replies | `SessionLines`, `SessionActions` with `PillAction`, `ArchiveHolds`, `OffAtFirst`, `AnswerOffers`; `data-tung-next-steps` and `--replies-row` on the page | Worktrees, Tutor, Visuals, Studio; `ArchiveHolds` by Assistants, Coordinator and Worktrees |
| Studio | `homeRows` | Tutor, Coordinator |
| Studio | `SessionFace`, `data-studio-asks` | Coordinator |
| Studio | `sessionSign` | Worktrees; read by Coordinator too |
| Studio | `data-studio-ends` | Coordinator, Tutor, Worktrees |
| Studio | `data-studio-rests`, `data-studio-chat` | Dictation, Replies, Limits, Notify, Coordinator |
| Studio | `ownFace`, `ownActs`, ids ending in `.every-page`; ids ending in `.page-act` | Assistants; Tutor |
| Notify | `SpeaksTo` | Assistants |
| Assistants | `MentionAssistant`, him to be mentioned by one press | Comments |
| Assistants | `@Alfred`, a mention whose subject has his `session` | Comments, by its rule for any mention with a `session` |
| Page bar | `data-page-view`, `data-page-row`, `data-page-content` for a kind's own view | Nobody yet; Pi's widgets, documents and boards are known to it |
| Page bar | `pageTool`; `PageFiles` for a kind as a file | Comments; nobody yet, widgets and documents are in it |
| Links | `PublicViews` | Nobody yet; widgets' own view is in it |
| Dictation | `BeginDictation` | Selection |
| Assistants | `AskAssistant` | Selection |
| Next | `data-next-from` | Replies |
| Worktrees | `MovesFirst` | Orbs |

**The plugin that needs information owns the registry. Plugins that have it contribute.** Nobody checks whether another plugin is there. If
the owner is off, contributions are just not read.

So for Archive: Replies decides when it shows, and asks its `ArchiveHolds`. Worktrees says there that a pull request is open, Assistants and
Coordinator what they look after. A new plugin with a reason to keep a session adds its own, and nothing else changes.

**Shared files are copied**, because a plugin's build can't use files outside it: `cheap.ts` and `turns.ts` (Replies, Titles, Next), `where.ts`
(Worktrees, Orbs), `done.tsx` (Replies, Studio, Coordinator). Change every copy; a test compares them.

## Workarounds we keep

These copy or work against Pi on purpose. Check them again when Pi changes.

- **Studio hides chat rows** (`studio/quiet-rows.ts`) by keys and attributes Pi doesn't promise. If one changes, a test names it and the rows
  simply show.
- **Studio styles Pi's parts by class name**, because tokens don't cover height, borders and spacing. `studio/test/names.test.ts` checks the names.
  Use `PI_ROAM_AT=<folder>` to test a new version before he updates.
- **Studio's Home replaces Pi's**, as Tung wants. "Show me around" is on it.
- **Studio's Home doesn't use Pi's `HomeParts`**, which allows one tile and no text about what waits. Tiles stay for a Pi without Studio.
- **Studio's Home tells whose a session is by its place's plugin**, because Tutor's older places don't say what they open with.
- **Documents and boards sort by creation time** on Home. Pi doesn't record changes.
- **Tutor's places are hidden from the sidebar with CSS.** Pi has no "don't list". Coordinators show there, so a thread opened in
  Coding has the sidebar's whole menu and a way back.
- **Who turned Replies off is in a table**, not a Pi mark, because marks are private and the server needs to know.
- **Titles copies Pi's rule for default names**, to recognise them. A test compares the two.
- **Titles puts its words over Pi's in a run's line** (`titles/doings.tsx`), by `data-scroll-anchor`, `data-transcript-activity` and the Ticker's
  class, because Pi lets no plugin draw that line. If one changes, Pi's words show.
- **Small models are chosen by price.** Pi has no setting for one.
- **Alfred searches and reads other sessions as his person** (`assistants/recall.ts`): Pi's message index answers only people, and
  a session's agents have no role on other sessions. Only an assistant gets it, as his session is his person's alone; a "Read other
  sessions" permission switches it.
- **Web uses `node:child_process`**, not `ExecutionEnv`. Its processes are part of the plugin, not a session's commands, and need an empty
  environment and Node's permission flags.
- **Web and Claude Agent both have the "whose session" rule** (`whose.ts`), because both use one person's sign-in. A test compares them.
- **Worktrees hides its switch by Pi's `data-sessions-location`** once another place is picked on the start screen, because Pi doesn't tell
  parts of the message box where the session will work.
- **Orbs presses "Scratch folder" for the person** after "Amp Orb" in Pi's location picker (`orbs/one-press.tsx`), by `data-command-row`. Pi asks
  for a folder on every machine. If the names change, that second step simply shows.
- **Orbs answers prompt reads from the Mac while an orb starts**, because Pi waits at most 10 seconds for a machine's `AGENTS.md` and then
  goes on without it.
- **Orbs uses `node:child_process`** for `amp`, which is this Mac's, not a session's command.
- **Coordinator adds its own element above the message box** for threads' questions. Pi has no slot there.

## For later: pull requests and the last step

Tung, 28 Dec 2026: a fixed rule for pull requests is too weak and will fall short. He doesn't use them yet, so nothing is built; start from how
he really uses them.

- **Now:** Worktrees holds a session out of the Archive while its pull request is open (`worktrees/replies.ts`), and Replies puts a plugin's
  last step in Archive's place (`replies/fitting.ts`). This misses a pull request the agent opened by hand in a project that pushes to main,
  one from another branch, and "I'm done with this one" while one is open.
- **Idea:** plugins give only facts (`SessionLines`: "#12 is open, 2 new comments") and what can be done (`SessionActions`). The model that
  suggests replies picks the last step from those and the talk. `ArchiveHolds` stays for sessions a plugin itself lives in, as Assistants' and
  Coordinator's.
- **Needed for it:** the model is asked only after an answer, so it has to be asked again when the facts changed by the time he comes back.
- **Also open:** a session that archives itself once its pull request is merged. Not built.

## Removed plugins

| Plugin | Removed | What it did, and why it went | Last commit |
| --- | --- | --- | --- |
| Recall | 30 Dec 2026 | Let every agent search other sessions of its project. It had to search as the owner, so it went to Alfred alone | 102974b |
| Drive | 30 Dec 2026 | Let an agent run and use a project's app in isolation. Off since 28 Dec 2026; the skill `proof` does this now | c97d7a9 |
| Diff map | 29 Dec 2026 | Drew a session's change as a map of its architecture beside the chat, from Ron Sanzone's idea. Didn't feel right; we wait for Ron's own | 8d69f65 |
| Prove | 27 Dec 2026 | A fresh agent tested each change. Too slow; AGENTS.md asks for it where it matters | 9aa4738 |
| Tour | 27 Dec 2026 | Explained a large change in steps. Agents do this when asked | 18df786 |
| Queue | 26 Dec 2026 | Managed queued messages. Pi has it: Alt+Enter or Send's menu | a2236ae |
| Tasks | 26 Dec 2026 | One conversation per project that split off work. Coordinator does it better | 6ef7d3d |
| Automations | 26 Dec 2026 | Scheduled prompts. Nobody made one | 5d7bc93 |
| Checks and Proof | 26 Dec 2026 | A panel for what one prompt does | 7157328 |

## What we would like from Pi

A way to mark a turn as quiet, leave a row out of the sidebar, add something above the message field, and pick a small model for small jobs;
and `detail` exported. Each would let us delete code.
