## [Unreleased]

### Added

- What the agent that tried it saw besides the points stands under the line of how it went: something odd that no point speaks of.
- Finished work is proven by itself, in every project: another agent of the same session uses the app, tries to make each point fail, and puts down what it saw by the app's own record. What failed goes back to the agent that did it, three times at most. One proof at a time on a machine; it goes on after a restart of Pi.
- Points nobody said are drawn from what was asked for, by a cheap model that also says whether the work is done and anyone could notice the change.
- "Prove it again", "Stop" and "Watch" in the panel, one line in the chat for how it went, and a switch in a place's Settings, on from the start.
- A mended fault is proven only once the same steps failed on the commit from before.
- Other plugins hear whether work is proven by itself, say that it is finished, wait for how it came out with all there is to look at, and stop it.
- Other plugins ask for a proof without a session of their own, and read whether one goes on.
- The panel is called Proof. What should be true when the work is done stands at its top as points, each with how it was tried: the steps, their pictures and films, what was read underneath, and for a mended fault the same steps from before.
- "Proven" is worked out from the steps. A proof is taken only from another session than the one that did the work, asked for it, on files it didn't change; it is out of date once they change and counts again when they are back. "Not checked" has its reason and never counts as proven.
- Agents say points and put down proofs with two tools; other plugins say points, read how they stand and ask for them to be proven.
- Passwords, keys and cookies are left out of what is kept of a proof; its pictures go after four weeks.

### Changed

- What happened underneath a step that went well waits for a press where it is long or only the page's own requests; short words, such as the row that is there, and all of a step that went wrong stand open.
- The project's commands and the goal stand under the points: one line until a command fails, and a row to open where none are named yet.
- The mark in the message box says how all of it stands, points and commands.
- The mark in the message box is a sign alone while there is nothing to do, "Failed" in red when they failed, and "Try 2" while Pi works towards a goal.
- A failed command shows what went wrong first, not the end of a stack trace, and all of it on the page itself, not in a small window to scroll in.
- A goal is one row, "Give Pi a goal", which opens to its field. While one goes on it stands first, with the only Stop; after one that didn't come true its words are there to start again.
- The pane is as wide as its view allows, without a box around the commands, and says nothing twice. A pencil beside Run changes the commands.
- With `tung.replies`, a pill over the message box runs the checks while the files have not passed.

### Fixed

- A point the working agent said isn't there a second time in nearly the same words.
- An input made up only to break something, that nobody would give, fails no point.
- What was asked for in a long message is quoted by its beginning, where it says what is wanted, to whoever looks at the change and proves it.
- The mark no longer has Pi warn of something read for nothing on a project's home.
- More than 12 commands are refused in words, before they are sent.
- A folder whose commands are taken away leaves no empty entry behind.

## [0.1.0]

### Added

- A project's own check commands, run by Pi: suggested from `package.json` or a `Makefile`, or proposed by an agent, and set by a person.
- One mark in a session's message box, true for exactly the files there are now, and a pane with each command's output.
- Goals: the agent goes on by itself until the checks pass, a number of tries is up, or the same failure keeps coming back.
- For other plugins' server code: whether a session's files passed, and running the checks now.
