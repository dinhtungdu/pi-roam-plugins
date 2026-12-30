# Working in this repository

How a screen should look, in Tung's words and in values: [`docs/look.md`](docs/look.md). Read it before you draw or polish one.
How to go through every screen and interaction, with the tools for it: [`docs/walk.md`](docs/walk.md).
What Pi has already, and how to build on it: [`docs/pi-core.md`](docs/pi-core.md). Read it before you build anything.
Which plugin owns what, how each stands to Pi, and what they offer each other: [`docs/integration.md`](docs/integration.md).

## Lean first

Tung, 26 Dec 2026: bare minimum, keep things simple. Before a new plugin, panel, setting or record: would Pi's own parts, a skill, a line
in AGENTS.md or one prompt at the right moment do? Then that. Something with little benefit isn't built, and what nobody uses is taken
out; Git keeps it.

Lean and quick: this is one person's software, so don't be too careful. Work without asking along the way: do it, look at it once on a
phone and a desktop, land it, mend what he reports. Polish is the last step of the same work. Care only for what can't be undone: his
data, other people, money. His Pi is 1.12.0; nothing older has to work.

Only for something big or risky, or when he asks: have a fresh subagent, told what should be true and nothing of your own view, try to break
it in the running app (the skill `proof`, on a test Pi) before you call it done. One round.

## The board

Tung keeps track of his plugins on the board "Our Pi setup" in this project (board 01a2b4c2-484f-743e-b6d1-ad8196e402a9): green keep, orange decide, blue being built,
gray taken out. Whoever adds a plugin, takes one out or changes what it is for changes its card there too, if his session may.

## The phone apps

`apps/android` and `apps/ios` are one app on two phones. A change to one goes to the other in the same commit, checked on
it, or the README of the phone that can't have it says why.

## A worktree for each session

Work in a copy of your own, never in the project's own folder: his running Pi loads from it, so nothing uncommitted stays there. If you
began there, move the session with `tung__worktrees__worktree__begin` (in a script) before you change files; `take` brings what you changed already.
Your next call works in the copy, its dependencies are installed, and it is cleared away by itself. Put finished commits on main with
`tung__worktrees__worktree__land`.

## One concern each

One suite, but separate plugins, and deep ones: a small plain interface with much behind it.

- Look in `docs/pi-core.md` first. Pi's own part, setting or command is used, extended or set; never a second one beside it.
- Tung, 30 Dec 2026: we prefer doing things the correct way. Before you build, ask: does what I add have a kind with a way in already
  (an action as Archive is one, a pill, a registry)? Then it goes in that way, as the others of its kind do, also where a shortcut
  beside it is quicker. Say so when that way doesn't fit, instead of building around it.
- A plugin has one concern, the first sentence of its README. What belongs to another's concern is built there.
- What it offers the others stands under "## For other plugins" in its README, in words of its own concern, in one file:
  a registry, a mark, a kind, a component. It needs nobody: with all others off it works, or its README says what it lacks.
- Whoever needs to know something owns the registry for it, and those who know contribute. So nobody asks who is there, and nobody
  reads another's store, entries, states, class names or attributes.
- To name another's contract, declare it again in a file that says "A copy of … in packages/<owner>/<file>", with a test that both
  match. A helper several need is one file, equal in each, that says "The same file in packages/<a>, packages/<b>".
- `test/apart.ts` holds this, from each package's `test/apart.test.ts`. A new package gets one too.
- Inside a package: few modules, each with a clear job; none that only passes things on. Where it is fine, leave it.

## Verify end to end before claiming anything works

Don't say a change works, is fixed or can be found somewhere until you have seen it happen the way the person will do it.

- Start where they start (Home, Coding's sidebar, a phone) and take the exact steps you are about to tell them. Opening
  a page by its address, or passing unit tests, doesn't prove they can get there.
- For anything on screen, run it in a real browser at phone and desktop size, and look at the screenshots.
- Match their setup: the built-in plugins they have on, and the Pi Roam version they run where possible.
- After `apply`, check their Pi: the plugin is `loaded`, its source is `ready`, and there are no page errors. That shows
  it loaded, not that it works.
- Say what you checked and where (test server or their Pi). If something couldn't be checked, say so plainly instead of
  presenting it as working.
- When a claim turns out wrong, add the missed path to the tests.

## Commit and push when done

When a change is finished and its checks and tests pass, commit it and push it to `origin` without asking.

- One commit per change, its message a plain sentence saying what it does, as in `git log`.
- `tung__worktrees__worktree__land` rebases on `origin/main` and pushes. At a conflict rebase yourself and keep what both wanted. Never
  force-push.

## Browser tests

They are skipped unless both variables are set. From a plugin's folder, with Node 26.15.1 or newer first in `PATH`:

```sh
PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<a Chromium binary> npm test
```

Playwright's `chrome-headless-shell` in `~/Library/Caches/ms-playwright` works. The tutor's tests also save screenshots
to the folder named by `TUTOR_SHOTS`.

## Keep testing fast

Tung waits while tests run. A small change is checked in under 15 seconds, everything in about a minute.

- Run only the tests a change touches, by name; run a package's whole set once, before pushing something bigger. In
  `packages/studio`: `test/only.sh "<words of the test's name>"`.
- Browser tests run side by side, each with a Pi of its own (`packages/studio/test/together.ts`), and a desktop and a phone
  are two tests, not one after the other. A test that moves a finger goes in a file of its own, as a page behind another
  doesn't answer it.
- Wait for what should happen (`browser.wait`), not for a time.
- A test that hangs fails within 45 seconds. When one hangs twice, stop and find out where; don't run it again to see.
- Every command ends at its limit, with all it started (`packages/limits`): 10 minutes, or its own `timeout`, an hour at most. What takes
  longer runs in the background with its output in a file.
- Take no lock before a test, and never wait for one inside a command.
- Stop only what you started, by its process id. Never `pkill` by a browser's name: other sessions test at the same time.

## A handed-out job has an end

Tung, 27 Dec 2026, of a subagent at work for over three hours: "we don't know what it's doing."

- **Who hands out a job** names its time in the task, 45 minutes unless it says why it needs more, and sets a one-off schedule
  (`badlogic__automation__tools__schedule` with `first`) for 30 minutes later: look at what it did and does, tell Tung in a line, and stop
  it if what is left isn't worth the wait. Once it has answered, remove the schedule.
- **Who does the job** pushes each mend as soon as its own tests pass, not all at the end. When the time is up it hands over what it has and
  says what is left. A test that fails on main too isn't its job: name it and go on.
- No command over 3 minutes in the foreground, no `sleep` for a test in the background: a message to you waits until it is over.

## When a package.json changes

Pi takes such a plugin as "needs install" until `npm install --ignore-scripts` ran in the project's own folder; then Apply, no restart (since
1.12). So do both right after it is on main, and change a `package.json` only where it is needed.
