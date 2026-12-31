# Page bar

The row of icons on an open page or document: copy it, download it, and what other plugins add.

## Use

At the end of a page's own bar: **Copy text**, **Download** (a page as HTML, a document as Markdown; a board has none) and **More** with **Share**, Pi's own. Comments
adds its icon in front. Rename, Move and Delete are in the menu of the page's tab, which has Share too.

## How it works

Pi has no slot in a page's bar, so `pages.ts` finds widgets, documents and boards by Pi's marks, and is the only file that knows them. Other views say it themselves. If those change, the row is gone
until that file is mended; nothing else breaks. A file is read by the server for whoever may open the page (`server.ts`). The words are asked
of the page itself, so Copy has what is on the screen (`words.ts`).

## For other plugins

- **The row on your own kind of thing** (an artifact, say): put these marks on its view, and it has the row with every tool in it, Comments too.

  | Mark | On |
  | --- | --- |
  | `data-page-view=""` | The view. Its value may be the thing's id, where neither the tab nor the address says it |
  | `data-page-row=""` | Where in it the icons go. None: its first element |
  | `data-page-content=""` | What holds the page: an element with its text, or an `iframe` |

  A frame must answer Pi's bridge for widgets (`run`), as nothing else gets into it.
- **A button on every page:** your web facet adds `pageTool("<its name>", Tool)` (`page-tools.ts`, copy the file) to Pi's `Components`. `Tool` gets
  the `page` and tells its buttons with `onButtons`: icon, label, `row` or `more`, whether it is on, a count. The row draws them, all of one size.
  `Tool` is there as long as its page is, so it may draw over it in a portal, and finds its
  own button by `data-page-button="<its id>"` in the page's view, to give it the focus back. While Page bar is off, nothing draws it.
- **A kind as a file:** its owner contributes to `PageFiles` (`contract.server.ts`): its `kind`, `ending`, `type` and `text`. One contribution each. A kind with none has no Download.

## Develop

`npm run check`, `npm test`. The row is tested in a browser by Comments' test, which needs it.
