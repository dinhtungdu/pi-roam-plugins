# Comments

Comments on any page or document, each a thread you can hand to an agent.

## Use

At the end of a widget's or a document's bar are four icons: **Comment**, **Copy text**, **Download**, and **More** with **All comments** and
**Share**.

- **Comment** turns comments on. Press a part of the page, or mark words, and write. The page's own buttons wait meanwhile. Escape or the
  icon again turns them off.
- The box starts with **@pi**: the agent of the session the page is open in answers. Put **@Alfred** or another session there, and it answers
  instead. Take the name out, and it is a note to the people here. Files, dictation and other mentions work as in every message box of Pi's.
- Each comment is a thread of its own: reply, mark it as done, reopen it from **All comments**. Many can go on at once.
- Whoever may open the page sees the threads, live, and writes under their own name. Asking an agent needs the right to write to it.
- A comment follows its words or its part into a new version. What isn't there any more says so in **All comments**.
- A public link never shows comments.

## How it works

Nothing is in the page. A small probe (`probe.ts`) says which words are marked, what is pressed and where the places are now; the marks, the threads
and the box are drawn over it. In a widget the bridge Pi gives every widget runs the probe (`frame-probe.ts`), so it works on any page, old or
someone else's.

A thread has a place, open or done, and the agents that haven't answered; a message has its author as Pi's server knows them, never as
the page says (`store.ts`). A comment that asks an agent goes into its main conversation, in the person's name (`asking.ts`). It answers with
the tool `tung__comments__thread__reply`, only where it was asked; if its run ends without that, its last words are the answer (`worker.ts`).

Pi has no slot in a page's bar, so `pages.ts` finds the pages by Pi's marks. If those change, comments are gone until that file is mended;
the threads are safe. Turning the plugin off hides them and keeps them. Pi's own Comment on a document is hidden while this is on.

## For other plugins

- A mention whose subject has a `session` asks that session's agent. So an assistant is asked by having a mention type of its own.
- A kind's things can be downloaded by its owner contributing to `PageFiles` (`contract.server.ts`): its `kind`, `ending`, `type` and `text`.

## Develop

`npm run check`, `npm test`. The browser test needs `PI_ROAM_BROWSER_TESTS=1` and `CHROMIUM_BIN`; `COMMENTS_SHOTS=<folder>` keeps pictures, and
`COMMENTS_WITH=<a plugin's folder>` loads one beside it, such as Studio.
