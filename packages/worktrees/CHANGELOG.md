## [0.1.0]

### Added

- New sessions start from the newest of the project's branch on `origin`.
- Where finished work goes, and the question before a copy is deleted, open once the copy's sheet has gone, never over it. The two ways say what they do in their names alone.
- A copy of the project for a session of its own, ready at once with its dependencies.
- A switch where a session is begun: new sessions of that project start in one.
- One press puts the finished commits on the main branch.
- The button stands on the model's line, after it; the sheet says how the copy stands in signs and words, and has one button: what to do next.
- For projects that don't push straight to main: open a pull request from the sheet, see its checks and comments, send them to the agent, and merge it.
- The pull request in the sheet is one row, its colour saying if it is well, broken or waits on you, with one button under it for the next step: also where `gh` is missing or not signed in (the agent sets it up), and one press where it conflicts.
- Other plugins' server code can ask what is in a session's copy that main doesn't have.
- The row under the message field stays one line on a phone: the button is its sign alone there, amber where a copy couldn't be made, and the copy's name is in its sheet. Where there is room the name shows, a long one cut with "…".
- Both choices of a project, whether new sessions start in a copy and where finished work goes, are in its Settings under Worktrees, as Pi's own settings are: the nearest at or above a session counts. The switch under the message field and "Finished work" in the sheet change the same ones. What was set before is carried over.
- The row under the message field is laid out by Studio alone: one line, the model first, gone while a phone's keyboard is up. Without Studio it is as Pi has it, the button first; that stays the sign alone on a phone and cuts a long name with "…".
- With `tung.replies`, a pill over the message box lands finished work and puts the session away, or opens its pull request; work left in the copy keeps the session out of the Archive there.
- A session's agent moves it into a copy by itself in the middle of its run, in the same conversation, with what it had changed already; it is told to before it changes files in the project's folder. It can bring in what's new and put its work on the main branch by the button's rules.
- A finished session's last pill says where its work is, with git's sign, purple for merged and green for an open pull request: "On main · Archive", or "In #12 · Archive" where work goes out by pull request. Before that it is the step still to do, "Open pull request" there.
- With Studio, a session whose work is out has that sign after its name in the sidebar.

### Fixed

- Git that doesn't answer ends after half a minute, or ten for what is slow, as meant, not after hours or days.
- A copy isn't deleted, and a session isn't moved into one, while its agent works: the sheet says to wait or stop it.
- The button is under the main conversation alone: under a subagent's messages its sheet spoke to the subagent.
