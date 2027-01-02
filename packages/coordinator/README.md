# Coordinator

One ongoing chat for a piece of work of any kind: opening a café, planning a trip, writing a text. It answers quick things itself
and starts a thread for each bigger task. You see which threads are working, done or waiting for you.

This is Mario Zechner's plugin (MIT, `LICENSE`), copied from https://github.com/badlogic/pi-roam-coordinator at 88d1c89 (0.2.0) and
renamed. We changed the screens (`app.module.css` and the `.tsx` files), the folder a new one gets (`making` in `server.ts`) and a
few sentences in `prompts.ts`. The server, store, reports and rights are his. To see what he changed since, run
`git diff 88d1c89 origin/main` in a clone of his. Coordinators made with his plugin don't show up in this one.

## Begin

Open **Coordinator** in the bar (or its tile on Home without Studio) and press **New**. Give it a name, a goal, any context (files,
folders, a note) and a folder to work in. It gets a new folder unless you pick one. You can change all this in its Settings.

**Make it a project** in a session's menu (Coding's sidebar) is for work that outgrew one session: a coordinator
named after it, in the same place, takes the session in as its first thread, with all its history, and shares it there
if it was Private. The thread is asked for a handover (what works, what is open, how to work on it), which reaches the
chat as its report, and the coordinator tells you from it where the work stands, so you go on there. Ask an agent to
make its session a project and it puts a card before you (in the chat and your Inbox) whose **Make** does the same.

**+ New** in a project makes one that uses the project's folder. Agents can make one when asked, unless **Coordinator tools** is off
in the Global settings.

## On screen

- **The list** shows every coordinator you can open. What waits for you comes first.
- **Chat, Threads and Context** are tabs on a phone, with the views kept beside them; swipe left or right to go to the
  next or the one before, the page following your thumb; right on Chat goes back to the list, and in a thread
  (from its chat) or anything else opened here back to where it was opened, as its back button does. Every swipe in the suite feels
  the same (`swipe.ts`, shared with Studio). On a desktop the chat is beside the other two.
- **A question for you** is an amber card you can answer in the chat or the list. A desktop shows it in the list only.
- **Threads** has what was made at the top (the newest eight, as pictures), then the threads in groups you can fold. From five threads on
  there is a search, which also looks at what a thread made. Under a thread are the things it made, the pictures its answers
  showed (a line such as "After: `/work/after.png`"; press one to see it large), and what other plugins say of its
  session, such as [Worktrees](../worktrees)' pull request. The layout is after
  [pi-roam-projects](https://github.com/benvinegar/pi-roam-projects) by Ben Vinegar (MIT).
- **+** after the tabs makes a thread, a scheduled task, a document or a board, each with Pi's own form. **Show in a tab** keeps
  something made as a tab of its own; **Close this tab** in the same menu ends that. The tabs are yours alone: a mark on the thing, as a
  pin is.
- **Scheduled** lists what runs later: things of the [Automation](https://github.com/badlogic/pi-roam-automation) plugin in the chat or
  its threads. A new one wakes the coordinator. Without that plugin there is no such group.
- **A thread at work** shows the step it is at, such as "Step 2 of 5 · Compare the prices", once it gave its steps.
- **A thread given work** is a quiet line under what the coordinator did, its creature walking while it works. A press opens it.
- **A report** from a thread is one line in the chat. Unfold it to read it all and open the thread. Where the
  coordinator wrote about it, a curve leads from its line down to those words, and the line is only the thread's name.
- **Context** takes files, folders, documents, boards and, with [Notes](../notes), notes. **More…** has MCP servers, instructions
  and skills.
- **Press the name** of a coordinator or thread for what you can do with it: new thread, goal and limit, Resolve, Open in Coding,
  Share, Rename, Archive.
- With [Visuals](../visuals), answers can have **Open** and **Start** buttons for notes, threads and suggested work.
- With [Studio](../studio), threads show as creatures, coordinators show on Home, and answers of only "✓" (nothing to add) are hidden.
- Coding's sidebar lists coordinators and their threads as places and sessions, so **Open in Coding** on a thread
  lands on it there, with Pi's whole menu and the way back through the sidebar.
- **In Coding** a coordinator's row's **⋯ › Open in Coding** shows its chat, threads and context beside the sidebar
  (a view of its place, `in-coding.tsx`). Its row's menu there has **Goal and limit** beside Pi's own items;
  **New…** makes a thread.

## How it works

- **A coordinator** is a place with its own session (the chat) and its threads, which are normal sessions. You can open, message,
  stop, move, share or archive a thread like any other, or start one yourself.
- **Threads** are grouped by state: waiting on you, ready for review (an answer you haven't seen), failed, working, idle, resolved. A thread is resolved when you or the
  coordinator say so, or after a quiet week.
- **Context** lists what you added, and the documents, widgets and boards made here and in the threads.
- **Files and folders in Context** are stored as Pi Instructions that name the path (`sources.ts`), so nothing is copied. The
  coordinator looks for new files whenever someone writes about the work, and keeps notes up to date. Threads only read. Press one
  to change its instructions or remove it; the file itself stays.
- **Reports:** when a thread finishes, the coordinator reads its answer and checks it against the task. If a thread only answered
  you, there is no report, but the next one mentions it. Reports wait while the coordinator is archived or the thread is Private.
- **The limit** is how many threads run at once, 4 at first. Every running thread counts, but only those the coordinator starts are
  held back. The coordinator is told when there is room again.
- **The goal** is read by every thread.

## Who can do what

Everyone in the place shares one coordinator. Anyone who can read its chat can read all reports.

| Role | Can |
| --- | --- |
| Viewer | read the chat, threads and list |
| Participant | also write, answer questions and resolve threads |
| Editor | also change the goal and limit, start threads, change models and machines |

- **Waiting for you** shows only questions you may answer. If you join after a question was asked, you don't get it.
- Threads the coordinator starts belong to nobody. Everyone uses them by their role.
- **A Private session** is hidden from the coordinator. When it is shared again, everyone here can read all of it, and its
  waiting reports arrive. While Private, a thread counts towards the limit only if the coordinator started it.
- **Sharing one thread** shows only that thread. But its agent knows the coordinator's goal and may repeat it.

## Limits

- Threads share one folder. A thread that changes code is told to use its own git worktree. The plugin doesn't make or clean these.
- A new file in a Context folder doesn't wake the coordinator. It looks at the next message or report, on the machine the place
  works on.
- It doesn't handle pull requests or notifications. ([Notify](../notify) tells you about a thread's question.)
- Files a thread made are in its folder. Context shows them only if they are in a document, board or widget.
- Work beyond the limit isn't shown in the list. The coordinator has to remember it.
- Results depend on the model. Only two rules are enforced: the limit, and that the coordinator never waits for a subagent.
- Runs that end while the plugin is off, or in another place, aren't reported. Within about a minute the coordinator is told it
  missed something and to read the thread. For threads it never knew about, only `look` finds them.
- If an update lands between a long question and its answer, the report may have only the start of the question. It says so.
- The list shows details for the newest 5,000 live threads.
- If the place's default folder changes, the coordinator's session keeps its old one. Change it under its message box.
- If you delete the coordinator's session for good, it is made again, empty. If you archive it, restore it.

## For agents

`tung__coordinator__workspace__make({ workspace, name, goal?, location?, private?, from? })` makes a coordinator from any
session; with `from`, a session to take in as its first thread, it asks the person on a card instead (the request
`tung.coordinator.grow`), whose Make makes it with their rights. The
**Coordinator tools** setting turns it off. A coordinator has `start`, `tell`, `look`, `answers`, `read`, `message`, `stop` and
`resolve` in `tung__coordinator__coordinator`. A thread has `note`. See `api("tung__coordinator__coordinator")`.

## Develop

```sh
npm run format
npm run check
npm test
# in a real browser, keeping screenshots:
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<chromium> COORDINATOR_SHOTS=<folder> npm test
```
