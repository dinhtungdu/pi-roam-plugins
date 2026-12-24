# Look

One calm look for all of Pi: soft neutral surfaces, round shapes, chat bubbles, a clear blue and one type scale, in
light and dark. It changes how Pi looks, never what it does: style sheets alone, so turning it off gives Pi's own back.

## How other plugins fit in

Nothing here is written for a plugin by name, and nothing should be. The look works in three layers:

1. **`tokens.module.css`**: Elanor's tokens (colours, type, corners, shadows). Any plugin that styles itself with them,
   as Pi Roam asks plugins to, changes with everything else.
   **`type.module.css`** is the scale: few sizes, headings told apart by weight.
2. **`shapes.module.css`**: Elanor's components and Pi's rows (buttons, menus, lists, fields, switches, sheets). Any
   plugin built from them gets the shapes.
3. **`places.module.css`**: the conversation, its field, the sidebar's frame, the title bar, a session's tabs, Home.
   Pi's own places; what a plugin puts in them takes the first two layers.

A plugin with colours of its own written in, or controls it draws itself, works and keeps those. Fix that in the plugin
(use the tokens), not here.

## On a phone

One header: round buttons, and what shows named in the middle over its place. A session showing its chat alone has no row
of tabs; its + stands in the header, and the row is back once a second view is open.

## Changing it

The blue is `cerulian-blue` and "The blue" in `tokens.module.css`; corners are the three `radius` tokens there. See every
screen at once, on a desktop and a phone, in light and dark, with other plugins if you like:

```sh
LOOK_SHOTS=/tmp/look LOOK_GUESTS=/path/to/a-plugin PI_ROAM_BROWSER_TESTS=1 CHROMIUM_BIN=<Chromium> npm test
```

## Rules

- Rules match style sheets by the component's name in their class (`button-module_root__…`), which is no promised API.
  `test/parts.test.ts` fails when an update renames one; until fixed, that part looks as Pi draws it.
- Text keeps a contrast of 4.5:1 or more on every surface, in both themes.
