# What Pi has already

Read this before you build anything here. It says what Pi Roam offers by theme, where a person meets it, and how a plugin
builds on it. Is it here: use it, extend it or set it. Only what is under **Pi has none** is ours to make.

Seen in 1.10.0; Tung runs 1.12.0. `P/` is `plugins/` in
`node_modules/@earendil-works/pi-roam`, `v1` is `@earendil-works/pi-roam/v1`. A plugin's contract is `P/<name>/contract.ts`
(`v1/<name>`), with `contract.web.ts` (`v1/web/<name>`), `contract.server.ts` and `contract.worker.ts`. Pi's own index of what can
be extended on a page is `docs/ui-extension-points.md` there. How our plugins stand to all this: [`integration.md`](integration.md).

## Where a setting belongs

| It is about | Pi's place for it | How |
| --- | --- | --- |
| A person, on all their devices | Account > Preferences | `plugin(…).preference(key, …)`, `Preferences` on the server, `preferenceView` on the page (`v1/web/preferences`) |
| A person and one row (a session, a thing) | the row's own menu | a mark: `plugin(…).mark(…)`, `serveMarks`, `MyMarks.set`; read in `row.presence.marks` |
| One device | on the spot | `plugin(…).pageSlot(name, { initial, stored })`, never `localStorage` by hand |
| A project or place, and what is in it | that place's Settings | a thing of a settings kind: `override: true` (the nearest one counts), `thingPage(…, { configuration: true, settings })`. There is no registry for a section |
| One thing | its own Settings | `thingPage(…, { settings: { component, read } })` |
| The whole Pi, by its owner | Global > Settings | `PiSettings` (`v1/web`) |
| An agent's tools, on or off | a place's Settings, "Agent tools" | `toolSwitches` and its kin (`v1/harness`, `v1/server/harness`, `v1/web/harness`) |

Pi's four preferences: `pi.transcript.detail`, `pi.chrome.theme`, `pi.chrome.language`, `pi.commands.keys`.

## The chat

- **How much shows: Detail level**, Account > Preferences > Transcript, `pi.transcript.detail`: 1 Answers only, 2 Standard (at
  first), 3 With thinking, 4 Every step. It isn't exported: declare it again and hold the copy by a test (`packages/studio/detail.ts`, the one place here).
  It folds an agent's work, never messages. **Pi has none:** a way to hide, fold or reorder rows. Here Studio does that for all.
- **Your own entry** in a chat: `plugin(…).entry<Data>("x")`, `entryRenderer(self, Entry, Render)`. **A tool's call:** `toolCard`.
  The first plugin that names a kind or tool has it; nothing of Pi's is replaced this way.
- **Who wrote:** `InputAuthor` (`v1/harness`): `person`, `agent` (another session), `subagent`, `conversation`, `plugin`. Ask
  `inputAuthor(entry)`; never read it from the text.
- **Parts to replace, one owner each** (`componentOf(Token, Mine, { replaces: true })`): `SenderLine`, `AnswerFoot`, `WorkingMark`,
  `ComposerFooterView`, `Transcript`, `Composer` and more. Wrap `BuiltIn` where the token hands it to you.
- **Link to a message:** `TranscriptEntryLink`. **Views beside a chat:** `sidePart`, opened by `useSessionSide().open`.
- **Keys on rows** (`data-row-key`, `data-transcript-…`) are no contract. Only Studio leans on them, and a test names those it needs.

## Writing, sending, waiting

- **Steer** (Enter: at the agent's next step) and **Queue** (Alt+Enter: when it is done), also in Send's menu (long press, right click). Keys are the person's
  to change: `useKeyMatch`, never a bare `Enter`. A queued message stands in the chat with Edit and Cancel for who sent it; both, and Stop, give its words back to the field.
  **Pi has none:** changing places, sending a queued one now, going on after a failure. We had it and took it out: Pi's is enough.
- **The message box** is `SessionComposer`, with `/compact`, chat between people, attaching and the notice of a missing model. The bare
  `Composer` has none of these. A box that starts a session is `StartComposer`.
- **Room in it:** `composerPart(self, { slot })`: `controls` beside Send, `footer` under it, `below`, `attach`, `suggestions`. **Pi has
  none:** a place above the field, a hook before sending, a draft that follows you to another device.
- **Compact:** `/compact` or Cmd+K. **Quote:** under an answer, the whole of it.

## Sessions

- **State:** `markOf(row)` (`v1/web/sessions`): `failed`, `working`, `unread`, `idle`; draw it with `SessionMark`. **Pi has none:** "waits
  for you"; look at requests for that.
- **Unread** is a mark for each person, `ReadAt`; only final answers make a session unread. **Pins** are a mark of Coding's, not exported.
- **Order:** by last activity, places by name. No order by hand.
- **Name:** the first message, cut, once (`nameFromFirstMessage`). Rename: the row's menu, `Workspace.setName`.
- **Archive:** the row's menu, or `archiveWorkspace` on the parent. It stops the work. Nothing is archived by itself.
- **Lists that stay current:** `plugin(…).selection(…)`, `serveSelections`, `useSelection`; `depth: "below"` for all under a place.
- **From server code:** make one with `makeWorkspace(things, SessionWorkspace, …)`; speak to it with `SessionControl { session }`
  (`v1/sessions`): `send` (the same `requestId` lands once), `answer`, `stop`. "Tell me when it is done" isn't there: follow the row.
- **A person's own Send from the server**, with their page gone: `host.root(…, BACKGROUND_CONTEXT, { principal })` and
  `AgentConversation.submit` there. Rights, `@` names, chat mode and the `requestId` are as on a page (`dictation/outbox.ts`).
- **Clean up** when one is deleted: `SessionRemoved` (`v1/server/sessions`).

## Projects and what they open with

- A project is a place with a folder. Making it adds one thing, **Session defaults**: model, folder, shared, opens with. The nearest
  counts: `nearestDefaults` (server), `useNearestDefaults` (page). It has those four fields and takes no more.
- **Opens with** (a place's Settings) says what a press on its row shows; `null` is "Default" and is the person's choice too.
- **The sidebar:** `CodingRailSections`, `CodingRailRows` (one for each kind), `CodingRailActions` (a row's menu, orders 70 to 89 are ours).
  Pi drags a row and holds it for its menu. **Pi has none:** leaving a row out.
- **"+ New"** offers what kinds put into `Recommended`; `MakeElsewhere` says where making opens.

## Agents

- **Instructions:** things in a place's Settings (`InstructionsKind`), AGENTS.md files, skills, templates. A section for every agent:
  `HarnessPlugins` with `defineExtension({ sections, hooks, tasks })`, its text the same from turn to turn, or the cache is lost.
- **Tools** come from a thing in a place (`thingHarness`, `switchedTools`), so they can be switched off there. Name a tool in a text by
  `agentTool(…)`, never by hand. **Ends a run without an answer:** `afterTools` with `terminate`.
- **Other sessions' agents:** `pi__agent_to_agent__messages`. **Subagents:** other conversations of one session.
- **Models:** `SessionModels` lists what a session may use, with prices. **Pi has none:** a small model for small jobs, or one call to
  a model for a plugin. Ours is `cheap.ts`, the same file wherever it is needed.

## What needs a person

- **Requests** are the one way to ask: `plugin(…).request(…)`, `raiseAsAgents` (worker), `raiseAsServer`, drawn by `requestForm`. The card
  in the chat, the Inbox, its count and the history are Pi's. Never a list of open questions of our own.
- **Pi has none:** notifications outside the page, badges, sounds, a toast (ours: Notify). A failed command says so by itself.

## Roles and trust

- Viewer, Participant, Editor, Admin, None, for people and agents; a role holds for all below its place. An agent is Editor of its own
  session and asks for more (elevation).
- What may be done is a **tick** of the kind (`ticks: { … atLeast }`): ask `held.can.<tick>`, don't compare roles.
- The server's own calls (`host.root`) are checked by nobody: check who asked first.

## Apps, bars, Home

- `appView`: an app. `homePart`: one tile on Home, the first plugin's wins. `TitleBarItem`: something in the bar. `pageHold`: something
  for the page's life. `modalRouteView`: a page over any other.
- **Commands and keys:** `command(self, …)` and `useCommand`. They are in Cmd+K, and the person can change the key. Never a `keydown` of
  your own. Taken: Cmd+K, Cmd and + − 0, Cmd+Shift+T, Shift+F10, Cmd+A in a pane, Cmd+; before all of the panes', and those of the
  message box.

## Look and words

- Elanor's parts and `--semantic-…` tokens; light and dark are Pi's **Theme**, text size is Cmd + and −, so measure in rem. **Pi has
  none:** an accent, a density, a theme of one's own (ours: Studio).
- Rows, sheets and errors to build with (`v1/web`): `RowList`, `SwitchRow`, `ValueRow`, `ActionRow`, `RowSheet`, `SheetFrame`,
  `ConfirmSheet`, `ErrorLine`. A sheet by `useSheet` closes on Back.
- Texts: `plugin(…).messages(…)`, `Translations`. Pi's own words are translated into seven languages and exported by its contracts.

## Files, changes, machines

- **Changes** (`v1/vcs`, `ChangesPaneToken`): what changed, patches, comments to the agent. It only reads. **Pi has none:** worktrees,
  commits, merging, pull requests (ours: Worktrees).
- **Files:** `Files`, `fileViewer`, the pickers. **A command on a machine:** `reachMachine(…)`, then `env.exec`; never
  `node:child_process`. **Terminals** outlive the page; other plugins can't open one.
- **Documents, boards, widgets:** `DocumentKind`, `BoardKind`, `WidgetKind`, made by people and agents. An answer can't be drawn by Pi,
  and a file's picture in it is only its words (ours: Visuals).

## Behind the page

- **A thing** is what people see, share and give roles on. **A store** is a `local` with its tables, and only its plugin's business.
- **What changes shape** gets a new version and a step from the old (`evolveTable`, `migrate`). Never rename a kind or a table.
- **One plugin to another:** a small `local`, `remote`, registry or component token. It binds by name, version and shape, so the other
  side declares it again. Is the owner off, a call waits, and what was given to its registry lies there unread: so let the one that
  needs something own the registry, and the others give to it.
- **Work that outlives a call:** `runtime.host.root(…, BACKGROUND_CONTEXT)`, and something has to hold its object. `self.job` for work that
  survives a restart. **Pi has none:** an alarm or a schedule. A timer is one of your own, its time stored and
  caught up with at the start.
- **HTTP:** `plugin(…).route`, contributed to `Http`.
