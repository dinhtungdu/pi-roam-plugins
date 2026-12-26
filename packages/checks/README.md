# Proof

Shows whether what an agent built is true: what should be so when the work is done, each point tried in the running app by another
agent than the one that built it, with pictures, films and what was read underneath. Its plugin name is `tung.checks`.

- **By itself, in every project.** When an agent says its work is done and the change is one somebody can see, press, run or call,
  another agent uses the app and tries it. Over the message box stands **Proof** while it does; then one line in the chat says how it went,
  "3 of 3 proven", and a press shows the way there. Under it stands, in a sentence, what the other agent saw besides the points and you
  should know. Nothing for a question, for words and tests, or while the work goes on.
- **Points first.** What should be true, in a few plain sentences: said by the agent before it begins, or else drawn from what you asked
  for, never from what the agent says it did. They stand in the panel **Proof** (**+** in a session, or the mark beside Send), under one
  line that says how it stands: "2 of 5 proven, 1 failed, 1 not checked".
- **What failed goes back** to the agent that did it, with the steps. Once it says it is mended it is tried again. After the third failure
  in a row it stops, and the agent tells you what doesn't work.
- **Press a point** for the way there, step by step: what was done, what was seen, a picture or a film (large at a press), and what
  was read underneath, such as the row in the database. For a mended fault each step stands beside the same step from before.
- **Who did the work never proves it.** The one that proves is a fresh agent beside the session's own. It gets the points, what was asked
  for and the change, not what the other says of it. It can only read, use the app and put down what it saw: it has nothing to
  change files with, and no shell.
- **"Proven" is worked out from the steps**, never taken from an agent's word. What was done, the pictures and what was printed come from
  [Drive](../drive)'s own record of the run. One step that went wrong is a failure, without anything to look at there is no proof, the
  easy way alone is none, and a mended fault has to be seen failing on the commit from before. **Not checked** says why, and never counts
  as proven.
- **A proof is of exactly the files it was on**, committed or not. Change one and it is out of date; put it back and it counts again.
  A point that failed can't be taken off the list or worded anew until it is proven.
- **One mark in the message box** says the whole of it, points and commands: a tick when all is proven and passed, "Failed" in red, a
  clock when something changed since, a ring while something wasn't tried. Nothing where there are neither.

**Prove it again** in the panel has it done once more, **Stop** ends it, **Watch** shows the agent at it. A project's Settings have one switch,
**Proof: Prove finished work**, on from the start; off, the button still works.

Good to know:

- It needs [`tung.drive`](../drive) and what that needs (Node, a Chromium, ffmpeg for films). Without it points are said and shown, and a
  session another plugin asks can still prove them, but nothing is proven by itself and there is no button.
- One proof at a time on a machine: another session's waits, and its panel says so. One takes a few minutes, 45 at most.
- What it costs is in the session's own figure under the message box, for looking at the change (a cheap model of the same provider) and for
  the proof (the session's own model).
- With Drive's own switch off (Settings, Agent tools, **Use an app**) an agent can't use an app, and all it can say is "not checked".
- What is a session's own change is what was committed or changed in its folder since it began, not what a pull or a rebase brought in. Two
  sessions in one folder are told apart by nothing: give each a copy of its own ([Worktrees](../worktrees)).
- A session put away in the middle of a proof is not proven. With a goal, the proof begins once the commands pass.
- Files that change under a proof end it, and it begins anew, twice at most.
- A session's points are its own, and go with it. Of each point the last four tries are kept, four weeks at most, with small pictures
  and films of 20 seconds. After that the point wasn't tried.
- What looks like a password, a key or a cookie is left out of words and printed text. In pictures and films nothing is looked for: the app
  runs on made-up data.
- What a point is worth is what its words are worth: read them. An agent that proves can overlook a fault, as a person does.
- The files are those git doesn't ignore, so a proof needs a git repository. Not on Windows.

Not yet: a person can't write points in the panel; they tell the agent.

## The project's commands

Under the points, on one line until one fails: Pi itself runs the project's checks, such as `npm run check` and `npm test`, so "it
passes" is not only the agent's word.

- **Name the commands once.** **Commands that check the project** shows what the project's `package.json` or `Makefile` suggests;
  change it and press **Use these**. They hold for every session in that folder, its worktrees too. Or ask Pi for checks: it
  proposes them, and nothing changes until you press.
- **A press shows** each command, what went wrong first (all of it is one press away), and Run. The pencil changes the commands. While
  Pi works towards a goal, the mark beside Send says "Try 2".
- **A result is of exactly the files it ran on**, committed or not. Change one and it is out of date; put it back, or commit the
  same files, and it counts again.
- **A goal**: under the commands, **Give Pi a goal** and say what should be true when it's done. While the checks fail, that they pass
  stands there already. Whenever the agent's turn ends the checks run, and while one
  fails the agent gets its output and goes on. It ends when they pass, after 5 tries (or as many as you set), when you stop it or
  the agent, and when the same failure comes back twice. It goes on with no page open, and after a restart of Pi.

### Good to know

- A goal's end says that the commands passed, not that your words are true: what no command checks, nothing checks. An agent can
  also change what a command does (a script in `package.json`, a test). It is told not to; look at the changes.
- A command that writes files of its own (a report, a
  snapshot) makes its result out of date at once: let git ignore them. What is changed inside a submodule isn't seen.
- Commands run one after another through the shell, with what the agent's own commands have around them, 20 minutes each at most.
  In a folder below the one the commands were named for, they run in that one.
- "The same failure" is the same commands with the same output, but for times, temporary folders and the order of lines.
- A goal waits while the agent's subagents work. Between two tries the session looks done for a moment.
- Each session runs its own: a pass in one is not one in another.
- Whoever may choose where a session works may set and run its checks.
- The commands belong to the repository's folder on its machine, not to a project of Pi's: every session that works there has the
  same, in a worktree, in another project or in none. So they are set in the pane and are in no Settings. Whoever may set them can
  have a session run anything there anyway. A folder whose commands are taken away leaves nothing behind.

Not yet: running them by itself outside a goal, choosing among the commands, or keeping finished work off main while they fail.

## For agents

`tung__checks__points({ points })` says what should be true, the whole list each time; without `points` it reads how they stand.
`tung__checks__prove({ point, run, steps: [{ n, saw, held, against }], before, unchecked })` is for whoever was asked to prove another's: how
one point went, by the steps of a run of the app. It is refused, in words, for any other, without anything to look at, and on files that
changed since it first read the points.

`tung__checks__propose({ commands })` puts commands before the person; `tung__checks__run({})` runs those in force and answers how
each went.

## For other plugins

`contract.server.ts` checks no caller. Copy the contract you need and hold the two to each other in a test, as
`packages/tasks/worktrees.ts` does.

`Proof`, what done means for a session's work:

- `say({ session, points })`: the whole list, in order. A point keeps its proof while its words stay the same.
- `on({ session })`: whether finished work there is proven by itself, by the project's switch and with Drive on.
- `finished({ session })`: its agent says by itself that it is done, in the middle of its turn. `proves`: the change is one to try, and it is tried
  once that turn ends; what was said for it with `say` is tried in any case.
- `settled({ session })`: answers once nobody tries them any more, with the steps, pictures and films of each point by their paths. They go in
  their time: copy what is to stay. What failed was sent back by then, and is tried again by itself once it is mended.
- `stop({ session })`: ends what goes on.
- `points({ session })`: each with how it stands for the files as they are now (`untried`, `proven`, `failed`, `unchecked`, `stale`) and
  a `note`, what went wrong or why it wasn't checked; `trying` while an agent is at them, they wait for their turn, or what failed is on its way back.
- `prove({ session })`: has them proven now, by an agent begun for that. It happens by itself when the session's agent says it is done; this is
  for once more, or where the switch is off. With `by` another session proves them, begun for that: its agent reads them with
  `tung__checks__points` and puts each down with `tung__checks__prove`; what to say to it is yours. To have it done again after a change, ask again.

`Checks`, the project's commands: `Checks.standing({ session })` says whether the files as they are now passed, `Checks.run({ session })` runs
the commands to their end and answers each result.

With [`tung.replies`](../replies) on, **Run checks** may stand over the message box while the files as they are have not passed.
With [`tung.notify`](../notify) on, the phone tells you when something failed for the third time, not while it is being mended.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`points.ts` decides what a try shows and how points stand, `proofs.ts` keeps them and says who may prove, `evidence.worker.ts` takes the files
an agent names. `rules.ts` decides about commands (also what of an output shows first), `tree.ts` is git and the shell, `keeper.ts` runs,
`goals.ts` goes on.

`prover.ts` has finished work proven, by what `rounds.ts` keeps: `change.ts` decides what of a change is the session's and could be seen,
`brief.ts` is all that is said to models, `bench.worker.ts` asks them on the session's worker, `drive.ts` is Drive's contract. The agent that
proves is one of Pi's subagents. `CHECKS_REAL=1` runs `test/real.test.ts` with Claude itself, on your plan; `test/on-projects.ts` does so on a real
project's folder, and [`docs/proof.md`](../../docs/proof.md) says how that went. `shots.ts` (pictures and films made small), `gallery.tsx` and its styles are the same files as in `packages/tasks`. `CHECKS_SHOTS=<folder>` keeps the browser
test's screenshots, `CHECKS_LOOKS=<folder>` a picture of every state in four sizes and themes (two minutes and more),
`CHECKS_BESIDE=studio` runs both with other plugins on.
