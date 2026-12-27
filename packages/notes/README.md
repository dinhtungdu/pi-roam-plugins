# Notes

A note of your Obsidian vault, put where work happens in Pi: in a coordinator, a project or a session. It is the file itself, never a copy.

- **Add it:** Context → Add → **Note** in a coordinator, **+ New** elsewhere. The notes last changed come first; a word finds one without its
  accents ("mo quan" finds "Mở quán").
- **Read it in Pi:** a press shows it as it is now, and the page follows the file. **Edit in Obsidian** and its links to other notes open
  Obsidian on the device you are on. A vault needs the same name on each.
- **Agents there know of it** from then on, and in every session below. They read the file when they need it, follow your vault's own
  `AGENTS.md`, and change the note where you ask them to or where keeping it current is their part, as a coordinator's is.
- **`@` in a message** names a note put there or above.
- **Renamed or moved,** it says so and lets you choose it again.

## How it works

Pi keeps where the note is (`NoteAt`: machine, vault, path) and none of its words.

- People read it by Pi's own `Files`, agents by their own tools. So a note put in a place shared with others shows them nothing they couldn't
  read before, and it is no lock either: an agent that may work on this machine may read the whole vault, and is only told to leave it alone.
- The vaults are those in Obsidian's own list (`vaults.ts`); there is no setting. Only a person who may use the machine sees their notes.
- What agents are told is in `told.ts`: they commit the note as it is before they change it, where the vault is a Git repository, and write
  with the `markup` command where that is there. These are words they are given, not something Pi enforces.

## Limits

- It is written in Obsidian, not in Pi. Pictures in a note show as their description.
- Vaults on This device only, on a Mac or Linux.
- A note chosen again after a rename keeps its old name in Pi until you rename it there.
