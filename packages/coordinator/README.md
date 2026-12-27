# Coordinator

An app for work of any kind, a café to open, a trip to plan, a text to write: one conversation that never ends for each, where you
write everything. It answers quick things itself and starts a thread for each piece of work, several at once. You see which threads
work, which are done and which wait for you, answer a thread's question in the chat or the list, and find what they made beside them.

Mario Zechner's plugin (MIT, `LICENSE`), copied from https://github.com/badlogic/pi-roam-coordinator at 88d1c89 (0.2.0) and renamed
`tung.coordinator`. To see what he changed since: `git diff 88d1c89 origin/main` in a clone of his. The commit that added this folder has
his code as it was, but for names. Ours since then is what a person sees (`app.module.css` and the `.tsx` files), the folder a new one gets
(`making` in `server.ts`), and a few sentences in `prompts.ts`; his server, store, reports and rights are as he wrote them.

What you made with his plugin stays with his: the two know nothing of each other's coordinators.

## Begin

Open **Coordinator** in the bar (without Studio its tile on Home), press **New**, and say its name, what it is for, what it builds on (**Add context**: files,
folders, a note) and the folder its threads work in: a new one of its own unless you pick another. Its Settings change that later. **+ New** in a project makes one that works in the project's folder. An agent makes
one when asked to, where it may make places; **Coordinator tools** in the Global settings switch that off.

## On screen

- **The app's page** lists all you can open, what waits for you first, with one line: the question, what is at work, or the place it is in.
- **Context** can be added to before a word is said: a file or a folder on the machine, a document, a board, what other
  plugins recommend for a project (Pi's `Recommended`; a note, with [Notes](../notes)), and under **More…** all that Pi can add to a place (an MCP server, instructions, skills).
- **A phone** has Chat, Threads and Context one press apart; the chat keeps its place and your draft meanwhile. A desktop has the chat beside
  the other two.
- **What waits for you** is an amber card with its answers: in the chat over the message box, the longest waiting first, and in the list
  under its thread. Where a desktop shows both, it stands in the list alone.
- **A report** is one line in the chat, which unfolds to all of it, with what it made and the way to the thread.
- **With [Visuals](../visuals)** its answers are drawn: a note it changed or a thread it started with **Open**, which shows it in Pi, and work
  it came upon, which it offers and doesn't start, with **Start** at each and one button for all.
- **Behind the name**, of a coordinator or a thread, is what can be done with it: a new thread, goal and limit, Settings; Resolve,
  Open in Coding; Share, Rename, Archive.
- Coding's sidebar doesn't list them a second time.
- **With [Studio](../studio)** a thread is its session's creature, a coordinator is on Home among what is at work, and an answer that is only
  "✓", the coordinator's way to say it has nothing to add to a report, takes no room. Without it all looks like Pi.

## How it works

- **A coordinator** is a place. It holds the coordinator's own session, the chat, and its threads: ordinary sessions
  right beside it. So a thread can be opened, written to (also while it works), stopped, given another model or machine,
  renamed, moved, shared and archived as any session. You can start one yourself; the coordinator knows of it.
- **Threads** is the list, by what each needs from you: waiting for you (it asks you something, or it failed), working,
  new for you, idle, and resolved (marked so by you or the coordinator, or quiet for a week). A row says in a sentence
  where the thread stands.
- **Context** lists what was put in the place, the files and folders the work builds on first of all, and the documents, widgets and boards made here and in the threads.
- **A file or folder in Context** (a project's note, a folder reports arrive in) is Pi's own Instructions in the place, which name its
  path (`sources.ts`): nothing is copied, so what changes there counts at once. The coordinator looks for what is new in a folder
  whenever someone writes about the work, and keeps the notes up to date itself; threads only read. A press on it opens its
  words, to say otherwise ("Only read it"), or to remove it, which leaves the file as it is.
- **Reports:** when a thread's run ends, the coordinator reads its answer and checks it against what was asked. A thread that only answered you in itself reports nothing,
  but the next report says what people wrote and answered there.
  A report comes once per run and waits while it can't be told: the coordinator's session is archived or elsewhere, or
  the thread is Private.
- **The limit:** how many threads work at once (4 at first) is kept by the server. Every working thread counts, one with
  a busy subagent too, but only what the coordinator starts or wakes is held back; what people start or write to always
  runs. Refused for want of room, the coordinator is told once there is some. The goal is what every thread reads.

## Who sees and does what

Everybody in the place shares one coordinator. Who may read the chat reads the reports of all threads there, also
someone the chat's session alone was shared with. Their role in the place decides:

| Role | May |
| --- | --- |
| Viewer | read the chat, the threads and the list |
| Participant | also write in the chat and the threads, answer questions, resolve threads |
| Editor | also change the goal and the limit, start threads, change models and machines |

- **Waiting for you** is each person's own: the questions they may answer. Someone who joins after a question was asked
  isn't asked that one.
- Threads the coordinator starts belong to nobody: everybody in the place uses them by their role there.
- **A session made Private** is its people's alone while it is: the coordinator doesn't see it and hears nothing from it.
  Those who do see it find it in the list with a lock. Shared again, all of it can be read by everyone here, as in any
  session, and what it had to report is reported. A thread the coordinator started still counts for the
  limit while Private; any other Private session doesn't, as being held back by it would tell that it is there.
- **Sharing one thread** shows someone that thread and nothing else of the place. Its agent knows the place's goal,
  though, and may repeat it: share a thread only with people who may know it.
- The app's list on Home shows every coordinator you can open, wherever it is.

## Limits

- Threads share the place's folder. A thread that changes code is told to work in a git worktree of its own; the plugin
  makes none and cleans none up.
- A new file in a Context folder wakes nobody: it is read at the next message or report. A file or folder is looked for on the machine
  the place works on.
- It knows nothing of pull requests, and it sends no notifications. ([Notify](../notify) tells of a thread's question.)
- A picture or another file a thread made is in its folder; Context lists it only as part of a document, a board or a widget.
- Work beyond the limit waits in the coordinator's head, not in the list.
- What the coordinator and the threads do well depends on the model: they are told how to work, not made to.
- Only a run whose end the plugin saw is reported. What a thread did while the plugin was off, or in another place, isn't
  pieced together: within about a minute the coordinator gets one line saying when it missed something, and is told to
  read the thread before acting on it. A thread it never heard of gets no such line; `look` lists it.
- When an update falls between a long question and its answer, a report may know only the question's start. It says so,
  and the coordinator is told to read the thread first.
- The list shows lines and marks for the newest 5,000 live threads.
- The coordinator's session keeps the folder it was made with when the place's default folder changes: change it below
  its message box.
- A coordinator's session deleted for good is made anew, empty. In the Archive it stays the coordinator's: restore it.

## For agents

`tung__coordinator__workspace__make({ workspace, name, goal?, location?, private? })` makes a coordinator, from any
session; a place's **Coordinator tools** switch it off for the agents there. A coordinator's own session has `start`,
`tell`, `look`, `answers`, `read`, `message`, `stop` and `resolve` in `tung__coordinator__coordinator`, a thread
has `note`; `api("tung__coordinator__coordinator")` describes them.

## Develop

```sh
npm run format
npm run check
npm test
# the app in a real browser (a Chromium at CHROMIUM_BIN), leaving screenshots in a folder:
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> COORDINATOR_SHOTS=<folder> npm test
```
