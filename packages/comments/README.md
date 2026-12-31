# Comments

Comments on any page, document or board, each a thread you can hand to an agent.

## Use

**Comment** is the first icon in the row on an open page or document (Page bar), and **All comments** is behind its **More**.

- **Comment** turns comments on. Press a part of the page, or mark words, and write. The page's own buttons wait meanwhile. Escape closes what is open, then
  turns them off; so does the icon.
- The box starts with **@pi**: the agent of the session the page is open in answers. Put **@Alfred** or another session there, and it answers
  instead. Take the name out, and it is a note to the people here: the box says so, with one press to
  ask after all. A page opened outside a session has no @pi beside it, so there it offers Alfred. Files, dictation and other mentions work as in every message box of Pi's.
- On a board, press a shape: the comment stays with it however it is moved or changed, until it is erased. An empty spot works too. The pen rests
  meanwhile, and a drag or two fingers move the board.
- Ask an agent for a review ("review this page", "what is missing on this board?"), in the chat or in a comment, and it leaves comments of its own, each on
  the exact words or shape. Answer them there, or mark them done. "Do the open comments on this page" works too: it can read them.
- **Who is Pi?** Always the agent of the session you have the page open in. Another session's agent has that session's name, in the same thread too.
- Each comment is a thread of its own: reply, mark it as done, reopen it from **All comments**. Many can go on at once.
- Whoever may open the page sees the threads, live, and writes under their own name. Asking an agent needs the right to write to it.
- A comment follows its words or its part into a new version. What isn't there any more says so in **All comments**.
- A public link never shows comments.

## How it works

Nothing is in the page. A small probe (`probe.ts`) says which words are marked, what is pressed and where the places are now; the marks, the threads
and the box are drawn over it. In a widget the bridge Pi gives every widget runs the probe (`frame-probe.ts`), so it works on any page, old or
someone else's.

A board has eyes of its own (`board-probe.ts`): a place there is a shape's id or a point (`on-board.ts`), and the agent is told which, as its board
tools take it.

A thread has a place, open or done, and the agents that haven't answered; a message has its author as Pi's server knows them, never as
the page says (`store.ts`). A comment that asks an agent goes into its main conversation, in the person's name (`asking.ts`). It answers with
the tool `tung__comments__thread__reply`, only in its own threads and where it was asked; if its run ends without that, its last words are the answer, and if it has none the thread says so (`worker.ts`).

An agent comments with `tung__comments__thread__comment` on what it may open, as itself, when a person asks for it. The words or shape it names are
looked up in the thing first (`agent-places.ts`): one that isn't there refuses the whole call. `tung__comments__thread__read` gives it the threads,
and `…__take_back` removes one of its own that nobody answered.

It needs Page bar, which gives it its button and tells it which pages are on the screen. Turning either off hides the threads and keeps them.
Pi's own Comment on a document and Send to agent on a board are hidden while this is on. What an agent is called is worked out where it is seen (`names.ts`), never stored. An agent is drawn by its session's face (Studio's), or Pi's mark.

## For other plugins

- A mention whose subject has a `session` asks that session's agent. So an assistant is asked by having a mention type of its own.

## Develop

`npm run check`, `npm test`. The browser test needs `PI_ROAM_BROWSER_TESTS=1` and `CHROMIUM_BIN`; `COMMENTS_SHOTS=<folder>` keeps pictures, and
`COMMENTS_WITH=<a plugin's folder>` loads one beside it, such as Studio.
