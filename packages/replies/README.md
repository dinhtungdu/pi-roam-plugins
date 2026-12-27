# Replies

When the agent has answered, shows the best next steps as pills above the message box: answers to its questions, next steps, earlier requests still open, and what can simply be done.

A pill is one of two kinds, side by side in one row:

- **Words**, with the send arrow: what you will likely say next. A press sends them.
- **An action**, with a sign of its own: a press does it at once. Nothing is said in the chat, no model is asked, and it costs nothing. **Archive** puts a finished session away, by your own rights and as Pi's menu does; "Archived · Undo" at the top brings it back.

**Press** words to send them, exactly as they say. **Hold** it for a moment to edit it first: the
reply goes into the message box, after what is already there, and letting go puts the cursor there. It is the same with
a mouse and with a finger. With a mouse there is a quicker way too: over the arrow it turns into a pencil, and a press
there edits.

They also help you run the thread, not only answer it. The plugin knows **where the thread stands** and **what its agent can
do here**, so a pill can do in one press what you would otherwise do by hand:

- A finished thread gets **Archive**, or the words "Put it on main, then archive this session" while its work is still in a
  copy of its own. While a question, a request or a failure is open, nothing offers to end it.
- **Which actions there are** depends on the plugins you have on, and each is there only while it can be done:

  | Pill | Does | From |
  | --- | --- | --- |
  | Archive | puts the finished session away, with Undo | Pi |
  | See changes | opens Pi's Changes, where there are any | Pi |
  | Open Report.md | opens the page, picture or document the answer names | Pi |
  | Next: Export | goes to your session that has waited longest: a question or a failure, else an answer you haven't seen | Pi |
  | Push and archive, Push to main | puts the session's commits on the main branch, and the first the session away | [Worktrees](../worktrees) |
  | Open pull request | opens it, in a project whose work goes out that way | [Worktrees](../worktrees) |
  | ✓ On main · Archive, ✓ In #12 · Archive | says that the session's work is out, and puts it away. In place of Archive, which says nothing of work | [Worktrees](../worktrees) |
  | Open #12 | opens its pull request on GitHub | [Worktrees](../worktrees) |
- What no plugin does by itself stays words for the agent.

The pills are one row that scrolls sideways, the best next step first. They go away when the agent starts working again.

A **highlight**, drawn as with a marker, shows the words of the latest answer that matter most: the question it leaves
with you, or else a problem or the result. An answer where nothing stands out gets none.

**An answer that brings its next steps itself**, as a drawn one often does, has them here at once, as the agent wrote them,
and no model is asked. While it waits for you, with a form to fill in or a choice to make, nothing shows here: the answer is
the place to press. Next steps that can't be shown here stay in the answer.

## Turn it off for one conversation

In Coding's sidebar, open the conversation's menu (**…**, or a right click) and press **Suggested replies**. Or tell the
agent: "turn off suggested replies". The same turns them on again.

- **In some conversations they are off until you turn them on there**: those another plugin says so of, such as a lesson.
  Everywhere else they are on until you turn them off. What you chose stays.
- Off, nothing of this shows there: no pills, no highlight, no next steps an answer brings, and Pi's icons stand as they do
  without the plugin. Forms and choices in an answer stay.
- It is your own choice, for that conversation alone, on all your devices. Others there keep theirs.
- No model is asked while nobody there wants replies: "there" is who has said something in the part of the conversation
  the model would read, or has it open, and may write.
- On again, what the latest answer had comes back. An answer given while no model was asked gets none: the next one does.

## How it works

After each finished answer in a session's main conversation, the session's worker asks a **cheap model** for up to four
replies and the words to mark, in one request, without thinking: the cheapest one with a price from the provider the session itself uses (Claude Haiku for a
session on Claude Opus), so the conversation goes to no other company. It reads your messages and the agent's final
answers, newest first, up to about 24,000 characters: no tool calls, no files, not what subagents wrote. So requests
from earlier in the conversation count, also those from before a compaction.

- It also reads what the agent can do here, each plugin's tools by their names and in the plugin's own words, so a new plugin
  counts at once. And where the thread stands: its name, and what other plugins say of it, such as what isn't on
  the main branch. One that is off or slow is left out.
- Of the actions it is told only those that fit the session now, and picks by their ids. Whether one may be done is never
  the model's to say: the server looks again as the row comes up, as you come back to the page, and at the press. What would
  be refused isn't there: without the right to archive, while something works, with work that would be left behind.
- It names what is still open before it suggests anything, and what ends the thread is dropped by the plugin itself, not
  by the model, while anything is.
- The model is told nothing of your other sessions. Which one **Next** leads to is found on your own page, from those you may see, so nobody else learns of it. An answer that brings its own next steps shows those alone.
- When nothing is cheaper, or the provider has a configuration of its own (an address, headers or models you set), the
  session's own model writes them.
- That is one extra model request per answer (none for a drawn one that brings its next steps or waits for you), also in sessions nobody has open, but none where
  nobody wants them. Its cost is counted in the session's figures.
- An answer that leaves nothing to say gets no pills. A failed request shows none either, and is in the server log.
- The highlight is drawn over the words as ink is, found again in the answer as the page shows it: the answer itself stays as it
  is. When the model misquotes the answer, nothing is marked.
- The replies are kept with the session, so they are still there after a reload.
- Only people who may write in the session see them.
- Who has turned them off or on where is kept on the server, and goes with the session.

To stop it everywhere, turn the plugin off on the Plugins page.

## For other plugins

Nothing here names another plugin. Each may say something, in its own code, by a copy of a small declaration; while this
plugin is off that waits unread.

| | Where | What to contribute |
| --- | --- | --- |
| `SessionLines` | `contract.server.ts`, server | `{ lines(session, ctx) }`: a plain sentence for each thing you know of where a session stands, for the model that suggests |
| `SessionActions` | `contract.server.ts`, server | a list of `{ id, says, ends?, idle?, fits(session, ctx) }`: what a press can do in a session, when it is the next step (for the model), and whether it could be done now. `ends`: it ends the session, and takes Archive's place while it fits; `idle`: only while nothing works there |
| `PillAction` | `contract.web.ts`, the page | the other half, by the same `id`, handed to Pi's `Components` with `offered`, so a page without this plugin misses nothing: `{ id, title, icon, use(where) }`, a hook that answers what the press does as the person (`run`, or an `href` outside Pi), `undefined` where it can't, "wait" until that is known. `run` may answer words to show, and an Undo. `archives`: the session goes to the Archive after it |
| `ArchiveHolds` | `contract.server.ts`, server | `{ holds(session, ctx) }`: whether something keeps the session out of the Archive |
| `OffAtFirst` | `contract.server.ts`, server | a live list of `{ session }`: sessions where the replies are off until a person turns them on |
| `AnswerOffers` | `contract.worker.ts`, a session's worker | `{ offers(answer) }`: the next steps your language in an answer brings (`steps`), and whether it waits for the person (`asks`) |

An action is nothing that can't be undone, costs money or reaches other people, unless what it opens asks first.

On the page, `data-tung-next-steps` says where an answer's own next steps are; the nearest one holds, and only this plugin
sets it. `"taken"` on a conversation (`[data-transcript]`): they have their place over its message box, or the person wants none, so leave
them out of its answers. `"left"` on an answer: its own aren't there, so show them. Without it, show them.

`--replies-row`, set on the message field's foot (`[data-main-foot]`), is how high the row of replies is, and Pi's icons beside
it: a theme gives both the height of its own buttons.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`REPLIES_SHOTS=<folder>` keeps the browser test's screenshots.
