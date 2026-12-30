# Notes

Links a note from your Obsidian vault to a coordinator, project or session. It is the real file, never a copy.

- **Add one:** Context → Add → **Note** in a coordinator, **+ New** elsewhere. Search ignores accents: "mo quan" finds
  "Mở quán".
- **Read it in Pi.** The page updates when the file changes. **Edit in Obsidian** opens it there, and so do its links to other
  notes. The vault needs the same name on each device.
- **Agents know about it**, there and in every session below. They follow the vault's `AGENTS.md`. They change the note only
  when you ask, or when keeping it current is their job, as it is for a coordinator.
- **`@`** in a message can name the note.
- **Any note an agent hands you opens whole in Pi**, over the page you're on, even one never put at a place. Agents link it as
  `?modal=tung.notes.note/<its full path>` instead of giving the bare path, which would only open beside a chat.
- **If the file is renamed or moved**, Pi says so and lets you pick it again.

## How it works

Pi stores only where the note is (`NoteAt`: machine, vault, path), not its text.

- People read it through Pi's `Files`, agents through their own tools, so adding a note gives nobody new access. It doesn't
  block access either: an agent that can use this machine can read the whole vault. It is only told not to.
- Vaults come from Obsidian's own list (`vaults.ts`). Only people who may use the machine see them.
- `told.ts` has the agents' instructions: commit the note before changing it if the vault is a Git repository, and use the
  `markup` command if it is there. Pi doesn't enforce these.

## Limits

- You can't edit a note in Pi. Pictures show as their description.
- Only vaults on This device, on a Mac or Linux.
- After you pick a renamed note again, it keeps its old name in Pi until you rename it there.
