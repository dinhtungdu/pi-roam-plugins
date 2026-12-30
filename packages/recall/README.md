# Recall

Lets agents search and read what was said in the other sessions of their project, so "do you remember when we built X?" finds it.

## For agents

Two tools behind code mode, `api("tung__recall__sessions")`:

- `tung__recall__sessions__search({ query, limit? })`: people's and agents' messages in other sessions, best first, each with its
  session's id and name, where it is, its `conversation`, `entry`, when it was said and a short quote. Every word is required;
  `"quoted phrases"` and `word*` work (Pi's own message index).
- `tung__recall__sessions__read({ session, conversation?, entry?, around? })`: what was said around a hit, or a session's last messages.
  Tool calls show as their names only.

This session's own history stays with Pi's `pi__context__tools`.

## Rules

- **Scope:** the sessions in the asking session's project. A session in no project, as Alfred's at the top level, looks in every
  project. (So any top-level session does; today that is the assistants'.)
- **Rights:** a session shows only where the asking session's agents may read it (Pi's `SessionAccess` for them), and reading goes
  through that session's own conversation as those agents, so Pi checks it again.
- Pi's index lets only people search, so the server asks it as the Pi's owner, then leaves out what the agents may not read.
- What a session said is found once its worker indexed it (Pi indexes while a session is open). Reading a session starts its worker.

## How it works

| File | Job |
| --- | --- |
| `contract.ts` | The remote a session's worker asks, for its own session only |
| `server.ts` | Searches Pi's index, judges each hit as the asking agents, reads entries |
| `worker.ts` | The two tools |
