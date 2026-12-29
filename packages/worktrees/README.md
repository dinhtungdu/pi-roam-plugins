# Worktrees

Gives a session its own copy of the project (a git worktree), so sessions never edit the same files.

- **New sessions:** the **Worktree** switch under the message box. While it is on, every new session in that project gets a copy.
  It applies to everyone in the project, and is also in the project's Settings.
- **In a session:** the same spot shows the copy's name, such as *swift-otter*. Press it to see what isn't on main yet, ask the
  agent to commit, **Push to main**, bring in what's new, or delete the copy.
- **A session in the project's own folder** can move to a copy at any time, by your press or by itself.

## What the agent does

In the project's folder, the main agent is told to move to a copy before changing files, unless you want the change right there.
It has three tools (`tools.ts`):

- `tung__worktrees__worktree__begin` moves the session while it works. `take` brings its own uncommitted files along, all or
  none. Other uncommitted files stay, and the answer lists them.
- `…__update` brings in what's new.
- `…__land` does what the sheet's button does: push to main, or open a pull request. The agent is told to use it only when you
  or the project's instructions ask for it.

Subagents don't get these. Only a person can delete a copy.

## Settings

**Worktrees** in a place's Settings has two choices: whether new sessions start in a copy, and where finished work goes. The
nearest setting at or above a session counts. **Override here**, or a first press on the switch, gives a project its own.
**Disable here** means no copies, and straight to main. Editors can change these; agents need Admin.

## Why it is quick

A new worktree has no `node_modules`, `.env` or build output. We clone those from the project's folder with copy on write, so
they take no space until they change. On a Mac, whole folders are cloned in one step (`clonefile`).

One copy is always prepared ahead. Taking it needs about 50 ms for this repository with 755 MB of dependencies, against 1.5 s
without one ready and 14 s for `cp -Rc`. Measure yours with `node test/bench.ts <repository>`, with the same register flags as
`npm test`.

## What goes where

- Copies are in `.worktrees/<project>/` beside the project's folder. Branches are `pi/<name>`.
- A new session first brings the project's folder up to `origin`'s newest, with or without a copy. The folder is left alone if it has
  uncommitted changes or unpushed commits, or if `origin` doesn't answer within 10 seconds.
- A copy starts from what is **committed** in the project's folder.
- Files git ignores come along, except logs and other tools' worktrees. After that each copy has its own, including any local
  database. A Python `.venv` still points to the original folder: make a new one before you change what is installed.

## Push to main

Rebases the commits on the newest main branch, pushes them and updates the project's folder. Never forced. Without a remote named
`origin`, it only updates the folder.

- A **conflict** changes nothing. It names the files and offers to have the agent fix it.
- If uncommitted files in the project's folder are in the way, the push still counts and that folder is left alone.
- It runs no tests, but the repository's git hooks do run.

"Main" is the branch the project's folder was on when the session began.

## Pull requests

In the worktree's sheet, choose **Finished work** → **Open a pull request**. This applies to the whole project.

- The button pushes the branch and opens the request. Title and text come from the commits.
- The sheet then shows its state: green when it can be merged or is merged, red when a check failed, amber when it needs you. It
  lists failed checks and new comments, with one button for the next step: push, fix a check, fix a conflict, send the comments
  to the agent, or merge.
- **Merge** shows only when GitHub allows it. It stops if there is a newer commit than you saw. It uses the repository's merge
  setting.
- After a rebase it pushes with `--force-with-lease`, only over this copy's own commits. If someone else pushed to the branch,
  it stops and says so.

This needs GitHub's [`gh`](https://cli.github.com), signed in on the session's machine (`gh auth login`). If it is missing, the
sheet offers to have the agent set it up. GitHub Enterprise works once `gh` is signed in to it. If `origin` isn't on GitHub, the
button suggests pushing instead.

It doesn't:

- tell you about failed checks or comments while the sheet is closed
- know which comments were answered; "new" means not yet sent to the agent, whoever wrote it
- open drafts, ask for reviewers, use request templates, or open requests from a fork
- delete the branch on GitHub after a merge

This was tested against a fake `gh`, not real GitHub.

## Clean up

When you archive a session, its copy is deleted within the hour if all its work is on main or in a merged pull request.
Restoring the session makes it again. A copy with unfinished work stays. An unused prepared copy goes after a week.

Agents are told to stay in their copy, but nothing enforces it.

A project folder that is itself on a `pi/…` branch counts as a session's own copy, so no other is offered there.

Tested on a Mac. Written for Linux and SSH machines too, but not tested there. Not on Windows.

## For other plugins

`contract.server.ts`, for server code: `Worktrees.standing({ session })` says what a session's copy has that its base branch
doesn't. It doesn't check who calls.

`MovesFirst`, a registry in the same file: a plugin that moves a new session to a machine of its own says so here. That happens before
a copy would be made, so the session gets none at its start. Such a machine sleeps, so the hourly check leaves it alone. Its
`folderOf` names the project's folder on another machine, so the switch shows where the place's default is that machine.

`start-away.ts`, for pages: a component that says when the start page has such a machine picked. The switch hides meanwhile.

With [`tung.replies`](../replies), a finished session shows its last step above the message box:

| Its commits | Pill |
| --- | --- |
| Not out yet | **Push and archive**, or **Open pull request**, which doesn't archive |
| In an open pull request | none, and no Archive: the session stays until it is merged |
| On main, or merged | Replies' own **Archive** |

That comes from git and GitHub, not a model. It uses two of Replies' registries: `SessionActions` for the steps, `ArchiveHolds` to keep
the session.

With [`tung.studio`](../studio), git's sign follows the session's name in the sidebar: purple for on main or merged, green for an open
pull request. The server checks after each run, after each
push or merge from here, and once an hour. Only people who may start sessions in all of this Pi see it.

## Develop

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`.
`replies.ts` holds a copy of `tung.replies`' contract, and a test compares the two. `WORKTREES_SHOTS=<folder>` keeps screenshots,
`WORKTREES_BESIDE=studio,selection` runs those plugins alongside.
