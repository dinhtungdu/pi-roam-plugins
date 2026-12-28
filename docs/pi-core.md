# What Pi already has

Read this before you build anything. If Pi has it, use, extend or configure it. Build only what is marked **Pi has none**.

Written for 1.10.0; Tung runs 1.12.0. `P/` is `plugins/` in `node_modules/@earendil-works/pi-roam`, and `v1` is
`@earendil-works/pi-roam/v1`. A plugin's contract is `P/<name>/contract.ts` (`v1/<name>`), with `contract.web.ts` (`v1/web/<name>`),
`contract.server.ts` and `contract.worker.ts`. Pi's list of page extension points is `docs/ui-extension-points.md` there. For how our plugins use
all this, see [`integration.md`](integration.md).

## Where a setting belongs

| It is about | Place | How |
| --- | --- | --- |
| A person, on all devices | Account > Preferences | `plugin(…).preference(key, …)`, `Preferences` on the server, `preferenceView` on the page (`v1/web/preferences`) |
| A person and one row (session, thing) | the row's menu | a mark: `plugin(…).mark(…)`, `serveMarks`, `MyMarks.set`; read in `row.presence.marks` |
| One device | on the spot | `plugin(…).pageSlot(name, { initial, stored })`, never `localStorage` |
| A project or place and what is in it | its Settings | a thing of a settings kind: `override: true` (nearest wins), `thingPage(…, { configuration: true, settings })`. There is no registry for a section |
| One thing | its Settings | `thingPage(…, { settings: { component, read } })` |
| The whole Pi, by its owner | Global > Settings | `PiSettings` (`v1/web`) |
| An agent's tools, on or off | a place's Settings, "Agent tools" | `toolSwitches` and related (`v1/harness`, `v1/server/harness`, `v1/web/harness`) |

Pi's four preferences: `pi.transcript.detail`, `pi.chrome.theme`, `pi.chrome.language`, `pi.commands.keys`.

## The chat

- **Detail level** (Account > Preferences > Transcript, `pi.transcript.detail`): 1 Answers only, 2 Standard (default), 3 With thinking, 4 Every
  step. It folds an agent's work, never messages. It isn't exported, so copy it and test the copy (`packages/studio/detail.ts`, the only one
  here). **Pi has none:** a way to hide, fold or reorder rows. Studio does that for all of us.
- **Your own entry:** `plugin(…).entry<Data>("x")`, `entryRenderer(self, Entry, Render)`. **A tool's call:** `toolCard`. The first plugin to name a
  kind or tool gets it. You can't replace Pi's this way.
- **Who wrote it:** `inputAuthor(entry)` returns an `InputAuthor` (`v1/harness`): `person`, `agent` (another session), `subagent`, `conversation`,
  `plugin`. Never read it from the text.
- **Replaceable parts, one owner each** (`componentOf(Token, Mine, { replaces: true })`): `SenderLine`, `AnswerFoot`, `WorkingMark`,
  `ComposerFooterView`, `Transcript`, `Composer` and more. Wrap `BuiltIn` where the token gives it to you.
- **Link to a message:** `TranscriptEntryLink`. **Views beside a chat:** `sidePart`, opened by `useSessionSide().open`.
- **Row keys** (`data-row-key`, `data-transcript-…`) aren't a contract. Only Studio uses them, with a test.

## Writing, sending, waiting

- **Steer** (Enter) reaches the agent at its next step. **Queue** (Alt+Enter) waits until it is done. Both are in Send's menu (long press or right
  click). People can change keys, so use `useKeyMatch`, never a bare `Enter`. The sender can Edit or Cancel a queued message; that, or Stop, puts
  the text back in the field. **Pi has none:** reordering, sending a queued one now, going on after a failure. We removed ours; Pi's is enough.
- **The message box** is `SessionComposer`, with `/compact`, chat between people, attachments and the missing-model notice. Plain `Composer` has
  none of these. `StartComposer` starts a session.
- **Slots in it:** `composerPart(self, { slot })`: `controls` beside Send, `footer` under it, `below`, `attach`, `suggestions`. **Pi has none:** a slot
  above the field, a hook before sending, drafts that sync between devices.
- **Compact:** `/compact` or Cmd+K. **Quote:** under an answer, quotes all of it.

## Sessions

- **State:** `markOf(row)` (`v1/web/sessions`): `failed`, `working`, `unread`, `idle`. Draw it with `SessionMark`. **Pi has none:** "waits for you"; check
  requests instead.
- **Unread** is a mark per person, `ReadAt`. Only final answers make a session unread. **Pins** are Coding's own mark, not exported.
- **Order:** by last activity; places by name. No manual order.
- **Name:** the first message, cut short (`nameFromFirstMessage`). Rename from the row's menu or `Workspace.setName`.
- **Archive:** the row's menu, or `archiveWorkspace` on the parent. It stops the work. Nothing is archived automatically.
- **Live lists:** `plugin(…).selection(…)`, `serveSelections`, `useSelection`; `depth: "below"` for everything under a place.
- **From server code:** make one with `makeWorkspace(things, SessionWorkspace, …)`. Talk to it with `SessionControl { session }` (`v1/sessions`): `send`
  (the same `requestId` lands once), `answer`, `stop`. There is no "tell me when done"; follow the row.
- **Send as a person from the server**, with their page closed: `host.root(…, BACKGROUND_CONTEXT, { principal })`, then `AgentConversation.submit`.
  Rights, `@` names, chat mode and `requestId` work as on a page (`dictation/outbox.ts`).
- **Clean up** after a deleted one: `SessionRemoved` (`v1/server/sessions`).

## Projects

- A project is a place with a folder. Making it adds **Session defaults**: model, folder, shared, opens with. You can't add fields. The nearest one
  wins: `nearestDefaults` (server), `useNearestDefaults` (page).
- **Opens with** (in Settings) decides what a press on its row shows. `null` is "Default", which can also be the person's choice.
- **The sidebar:** `CodingRailSections`, `CodingRailRows` (one per kind), `CodingRailActions` (a row's menu; orders 70 to 89 are ours). Pi handles drag and
  hold on rows. **Pi has none:** leaving a row out.
- **"+ New"** shows what kinds put in `Recommended`. `MakeElsewhere` says where making opens.

## Agents

- **Instructions:** things in a place's Settings (`InstructionsKind`), AGENTS.md files, skills, templates. For a section every agent gets, use
  `HarnessPlugins` with `defineExtension({ sections, hooks, tasks })`. Keep its text the same between turns, or the cache is lost.
- **Tools** come from a thing in a place (`thingHarness`, `switchedTools`), so they can be switched off there. Name a tool in text with `agentTool(…)`,
  never by hand. **To end a run without an answer:** `afterTools` with `terminate`.
- **Other sessions' agents:** `pi__agent_to_agent__messages`. **Subagents** are other conversations in the same session.
- **Models:** `SessionModels` lists what a session may use, with prices. **Pi has none:** a small model for small jobs, or a single model call for a
  plugin. We use `cheap.ts`, copied where needed.

## Asking a person

- **Requests** are the only way: `plugin(…).request(…)`, `raiseAsAgents` (worker), `raiseAsServer`, drawn by `requestForm`. Pi provides the card, Inbox,
  count and history. Never keep your own list of open questions.
- **Pi has none:** notifications outside the page, badges, sounds, toasts (ours: Notify). A failed command reports itself.

## Roles and trust

- Viewer, Participant, Editor, Admin, None, for people and agents. A role covers everything below its place. An agent is Editor of its own session and
  can ask for more (elevation).
- Permissions are **ticks** of a kind (`ticks: { … atLeast }`). Check `held.can.<tick>`, don't compare roles.
- Server calls through `host.root` aren't checked. Check who asked first.

## Apps, bars, Home

- `appView`: an app. `homePart`: one tile on Home, first plugin wins. `TitleBarItem`: something in the bar. `pageHold`: something for the page's
  life. `modalRouteView`: a page over any other.
- **Commands and keys:** `command(self, …)` and `useCommand`. They show in Cmd+K, and people can change the key. Never add your own `keydown`. Taken: Cmd+K,
  Cmd and + − 0, Cmd+Shift+T, Shift+F10, Cmd+A in a pane, Cmd+; before every pane key, and the message box's keys.

## Look and words

- Use Elanor's parts and `--semantic-…` tokens. Light and dark come from Pi's **Theme**. Text size is Cmd + and −, so measure in rem. **Pi has none:** an
  accent, a density, custom themes (ours: Studio).
- Building blocks (`v1/web`): `RowList`, `SwitchRow`, `ValueRow`, `ActionRow`, `RowSheet`, `SheetFrame`, `ConfirmSheet`, `ErrorLine`. A sheet with
  `useSheet` closes on Back.
- Text: `plugin(…).messages(…)`, `Translations`. Pi's own words come in seven languages, exported by its contracts.

## Files, changes, machines

- **Changes** (`v1/vcs`, `ChangesPaneToken`): what changed, patches, comments to the agent. Read only. **Pi has none:** worktrees, commits, merging, pull
  requests (ours: Worktrees).
- **Files:** `Files`, `fileViewer`, the pickers. **Commands on a machine:** `reachMachine(…)`, then `env.exec`, never `node:child_process`.
  **Terminals** outlive the page; other plugins can't open one.
- **Documents, boards, widgets:** `DocumentKind`, `BoardKind`, `WidgetKind`, made by people and agents. **Pi has none:** drawn answers or file pictures in
  them (ours: Visuals).

## Behind the page

- **A thing** is what people see, share and give roles on. **A store** is a `local` with tables, private to its plugin.
- **Changing a shape** needs a new version and a migration (`evolveTable`, `migrate`). Never rename a kind or table.
- **Between plugins:** use a small `local`, `remote`, registry or component token. They match by name, version and shape, so the other side declares it
  again. If the owner is off, a call waits, but registry entries are just not read. So the plugin that needs something should own the registry.
- **Work that outlives a call:** `runtime.host.root(…, BACKGROUND_CONTEXT)`, and keep a reference to its object. `self.job` survives a restart.
  **Pi has none:** alarms or schedules. Make your own timer, store its time, and catch up at start.
- **HTTP:** `plugin(…).route`, contributed to `Http`.
