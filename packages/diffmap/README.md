# Diff map

Shows a session's change as a map of its architecture beside the chat, instead of a long diff: walk its flows, read each
part's code, and ask the agent about anything right where it is.

Inspired by Ron Sanzone's "super semantic" diff viewer (https://x.com/ron_sanzone/status/2137812027687010369).

## Using it

Open **Diff map** from the session's side menu. Until there is a map, it offers **Draw a map**, which asks the agent for
one. You can also just ask: "Draw a diff map of this change".

- **Map:** the change in layers, entry points at the top, foundations at the bottom. Each box is a part as a reader thinks of
  it, with its added and removed lines. Lines show what calls or feeds what; pointing at a box lights its lines.
- **Flows:** pick one to walk it step by step. The boxes of the flow are numbered, the current one is outlined, and the
  step's sentence stays at the foot with Back and Next. **Open its code** goes to that step's box.
- **A box:** what changed in it and why, what it comes from and goes to (press one to go there), and the diff of its files.
- **Notes:** **Ask about …** on the whole change or a box, or press any new line of code. The note goes to the agent as your
  message, and its answer appears under your note. **Notes** lists them all; **Remove** deletes one.
- **Draw again** asks the agent for a new map once the change has moved on. The map shows the change as it was when drawn.

## For agents

`tung__diffmap__map` (behind code mode), told in every session:

- `draw({ map })`: reads the change in the agent's folder (everything since the branch it left from, new files included)
  with git, and saves it with the map: `title`, `summary`, `layers`, `boxes` (each with its `files`), `edges` and `flows`.
  It answers what to mend; files no box claims go in a box called Other.
- `answer({ note, text })`: answers a person's note, which arrives as a `<map-note id="…">` element.

## Limits

- One map per session: drawing again replaces it. Notes stay.
- A file's patch is kept up to 200 KB, all of them up to 1.5 MB, and at most 150 new, untracked files are read. Larger ones
  say "Too large or binary to show".
- It works without Pi's Changes pane (`pi.vcs`), but needs git where the session works.

## For other plugins

Nothing.
