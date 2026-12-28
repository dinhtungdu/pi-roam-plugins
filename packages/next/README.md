# Next step

Draws a hand-drawn arrow at the best thing to press next.

- **In a session**, after an answer, it points from the key words to the button that moves things on: a suggested reply, a
  link, or any plugin's button.
- **Elsewhere**, it points at the session that has waited longest for you, if the page shows it.

It goes away when you press or type, and hides when its target is out of sight. If nothing stands out, there is no arrow. It
never points into a Pi request, such as an approval or question, and the model is told not to pick buttons that allow, pay or
delete. You can click through it.

## How it works

It reads the visible buttons and links on the page, without the sidebar, tabs and message box. It knows no other plugin.

In a session, those labels and the end of the chat (up to about 8,000 characters) go to the **cheapest model** from the
session's own provider, or the session's model if none is cheaper. The model picks one target or none.

- This is one small request per answer you look at, and up to three if new buttons appear. The cost is added to the session's
  total. Sessions you don't open cost nothing.
- No arrow in sessions whose provider has custom settings (address, headers or models).
- In a session, only people who may write there see it.
- Outside sessions it uses no model.

To stop it, turn the plugin off on the Plugins page.

## For other plugins

The arrow starts under the last marked words in an answer. Mark them with `<mark>`, or, to leave the answer unchanged, add an
element with **`data-next-from`** inside it, with one child over each marked line. With no mark, it starts at the answer's end.

## Develop

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`.
`NEXT_SHOTS=<folder>` keeps the browser test's screenshots.
