# Visual answers

The agent answers with tables, charts, drawings, forms and small tools that work right in its reply, with OpenUI's Intelligent UI. What you send with a button goes back to it as your message. It also shows pictures and short films right in its answer.

There is nothing to press to start: ask as you always do. An answer begins with its words, and what has a shape (a comparison, results, figures, a plan, what the agent needs to know from you) is drawn below them while it is written.
Short replies stay words; ask for plain text to have any other answer in words too.

- **A button** sends what it stands for as your message.
- **What is in Pi**, a note, a document or a thread, opens in Pi at a press, beside the chat where there is room.
- **A form** is sent by its button: the message says each field and what you chose. It folds to that once sent, on every
  device; **Revise** opens it again as you left it on this one.
- **A choice** made stands alone; **Revise** brings the others back.
- **Next steps** show above the message box while [`tung.replies`](../replies) has them there, where one can be edited first;
  else as buttons in the answer.
- **A tool** works in the drawing itself, without asking the agent: a calculator follows its numbers, a list is ticked off, a
  guide goes on step by step, a timer runs, a text is copied.
- **A drawing** shows what is hard to picture in words: parts, steps, how something works.
- **Copy** under an answer copies it as it was written, the drawing as its source.

- **A picture**, such as a screenshot of what it just built, stands in the answer, two or three side by side. A press shows it as
  large as the screen, in Pi's own viewer; the next is a swipe away.
- **A film** plays in its place at a press, without a sound, and is large at a second one, where its sound can be put on.

It wears whatever theme Pi does, light or dark. A drawing that can't be drawn shows its source.

## Pictures and films

Ask "show me", or for a screenshot. The agent writes a line of its own, what is to be seen and the file's path:

```md
Before: `shots/before.png`
After: `shots/after.png`
```

That is plain Markdown: with the plugin off, and under **Copy**, the words and the path are there, and the path opens the file.
A line in a list, a table or a sentence stays as it is.

- **What shows:** PNG, JPEG, WebP and GIF up to 20 MB, MP4 and WebM up to 200 MB, as far as your browser plays them. Nothing from
  the web, no SVG or HTML, no hidden file. Nothing is made smaller. A GIF moves by itself.
- **Who sees it:** the file comes through Pi's Files, asked anew as whoever looks. Somebody who may only read the session sees what is
  in its folder and its uploads, and "Not yours to open" for the rest.
- **What isn't there says so** in one quiet line: no longer there, too large, can't be shown, its machine can't be reached.
- **How long:** nothing is copied, so a picture shows as long as its file is there, and as the file is now: one written over is another
  picture in the old answer, too. The agent is told to put what it makes only to show in the session's own folder of Pi's uploads,
  under a new name. Pi doesn't clear that folder, not even with the session. What it left in a temporary folder goes with that.
- Paths are read where the conversation works now. One that begins with `~` isn't shown.

## What it costs

The agent is told about every component and function the library has: about 3,500 tokens, and 150 for pictures, at the start of each session's prompt, read
from the provider's cache after the first request. Only the session's main conversation gets them; a subagent answers in words.

The library is part of the page's script, about 1 MB more to load the first time.

## How it works

`worker.ts` adds the `visual_answers` section to the prompt: one page (`guide.ts`) saying what a drawing is, what people
like, and the language, then the signature of every part. It is short on purpose. The model lays out an answer well by
itself, and rules make it literal: before adding one, try it without. `npm run openui` makes the prompt anew.

Pi gives a plugin no part inside an answer. The page finds the answers' code blocks that begin with `root = Col(`
(`places.ts`) and draws each inside its own block, so nothing in Pi is replaced: with the plugin off, the block is there
as code. A change in how Pi marks its answers would do the same. Drawings from before 28 December 2026 begin with `root = Card(`, in
the words of OpenUI's older library, and show as code.

A drawing looks as if Pi had drawn it, with whatever theme is on. `theme.ts` gives OpenUI Pi's tokens: colours, type,
corners, edges. `parts.module.css` has the little no token says. The button is Pi's own (`openui/button.tsx`), since a theme such
as [`tung.studio`](../studio) draws buttons by what they are. After a change here, look at every part, light and dark:
`VISUALS_SHOTS=<folder>`, and once more with `VISUALS_BESIDE=studio`.

A form is said by the names over its fields, read from the parsed drawing (`fieldsOf` in `source.ts`): the library itself tells
them by their names in the source.

Pictures are found the same way (`shown-places.ts`): a paragraph whose every line `shown.ts` takes for one, with its pictures inside it
(`shown.tsx`). They build on Pi's Files for the rights and the addresses, on its viewer, its sheets and where it says a conversation
works. The words with a picture are under it, in the middle, or from the left where it stands alone. A press on one leaves the focus
where it was, as what comes under an answer would move the chat. While an answer is written its files are looked at already, so a
picture stands at once at its size.

What a drawing offers is told to `tung.replies` by its `AnswerOffers` (`offers.ts`), read from the answer's text with the same
rule for what a drawing is as the page's. Where the page says by that plugin's `data-tung-next-steps` that it has them, the
drawing leaves them out (`visuals.module.css`).

The library itself is in `openui/`: `make.ts` bundles it into `library.js`, so installing the plugin installs no packages. It
changes a few places on the way, each named there: Pi's page refuses styles written in a `<style>`, so they go into style sheets of
the page's (`sheet.ts`), and formulas are drawn by the browser, as KaTeX's fonts are refused too. `own.ts` takes out what the page
doesn't load (`Image`, `YouTube`, `HtmlView`) and adds `Choices`, `Ask` and copying. To take a newer OpenUI, change its version in
`package.json`, install, and run `npm run openui`: it stops where a place to change is no longer there.

Drawings are the library's components only, never the agent's own HTML or scripts: a game is a widget of Pi's. They open web
addresses, and what is in Pi by its ids (`pi:<place>/<thing>`), as far as whoever presses may see it. Pictures from the web don't
show, as Pi's page loads none: a file has a line of its own.

To stop it, turn the plugin off on the Plugins page.

## Credits

Pictures in an answer are an idea of Son's [GenUI](https://github.com/sonlndv/pi-roam-plugins); none of its code is here.

[OpenUI](https://github.com/thesysdev/openui) (MIT, Thesys Inc.); see `THIRD_PARTY.md`.

## Develop

From the repository's top: `npm install --ignore-scripts`, then `npm run format`, `npm run check` and `npm test`.
`VISUALS_SHOTS=<folder>` keeps the browser test's screenshots. `VISUALS_REAL=1` has a real model asked to show something
(`test/shown-real.test.ts`) and to draw (`test/drawn-real.test.ts`), on your own Claude plan.
