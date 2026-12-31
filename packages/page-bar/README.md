# Page bar

The row of icons on an open page or document: copy it, download it, and what other plugins add.

## Use

At the end of a page's own bar: **Copy text**, **Download** (a page as HTML, a document as Markdown) and **More** with **Copy link**. Comments adds
its icon in front. What can be done with the thing itself, such as Share, Rename and Delete, is in the menu of its tab.
A page opened on its own has no tab, so there **More** has **Share** too.

## How it works

Pi has no slot in a page's bar, so `pages.ts` finds the pages by Pi's marks, and is the only file that knows them. If those change, the row is gone
until that file is mended; nothing else breaks. A file is read by the server for whoever may open the page (`server.ts`). The words are asked
of the page itself, so Copy has what is on the screen (`words.ts`).

## For other plugins

- **A button on every page:** your web facet adds `pageTool("<its name>", Tool)` (`page-tools.ts`, copy the file) to Pi's `Components`. `Tool` gets
  the `page` and tells its buttons with `onButtons`: icon, label, `row` or `more`, whether it is on, a count. The row draws them, all of one size.
  `Tool` is there as long as its page is, so it may draw over it in a portal, and finds its
  own button by `data-page-button="<its id>"` in the page's view, to give it the focus back. While Page bar is off, nothing draws it.
- **A kind as a file:** its owner contributes to `PageFiles` (`contract.server.ts`): its `kind`, `ending`, `type` and `text`. One contribution each.

## Develop

`npm run check`, `npm test`. The row is tested in a browser by Comments' test, which needs it.
