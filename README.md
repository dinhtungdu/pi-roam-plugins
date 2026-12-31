# Pi Roam plugins

Our plugins for [Pi Roam](https://pi.dev). Each folder in `packages/` is one plugin, named `tung.<name>`, with its own
version, changelog and tests.

| Plugin | What it does |
| --- | --- |
| [`assistants`](packages/assistants) | Alfred, an assistant you can call from any page. He remembers, reminds you and looks after sessions |
| [`claude-agent`](packages/claude-agent) | Use Claude in Pi through the Claude Code on this machine, with its own sign-in |
| [`coordinator`](packages/coordinator) | One chat that splits work into threads and shows how each is going. By Mario Zechner, adapted |
| [`dictation`](packages/dictation) | Speak a message, or hold a voice chat with the agent. Voice mode is built on [Mario Zechner's](https://github.com/badlogic/pi-roam-voice) |
| [`limits`](packages/limits) | Stops commands, models and tools that hang |
| [`comments`](packages/comments) | Comments on any page, document or board, each a thread that Pi, Alfred or people answer |
| [`links`](packages/links) | A public link to a widget, for anyone, without a sign-in |
| [`next`](packages/next) | Draws an arrow at the best thing to press next |
| [`notes`](packages/notes) | Links an Obsidian note to a coordinator, project or session |
| [`notify`](packages/notify) | Phone notifications when something needs you or is done |
| [`page-bar`](packages/page-bar) | A row of icons on an open page, document or board: copy, download, and what other plugins add |
| [`orbs`](packages/orbs) | Starts a session in a fresh Amp Orb: Pi stays on this Mac, the work happens there |
| [`replies`](packages/replies) | Suggested replies and actions above the message box. Inspired by [Amp](https://ampcode.com) |
| [`selection`](packages/selection) | A menu on selected chat text: reply, quote, discuss, copy, link |
| [`studio`](packages/studio) | Simpler navigation, a calmer look, a new Home, and a creature for every session. Its calm chat and compact input are inspired by [Amp](https://ampcode.com) |
| [`titles`](packages/titles) | Short titles for sessions and for each run of steps, written by a cheap model |
| [`tutor`](packages/tutor) | A Socratic tutor with skill levels and spaced review |
| [`visuals`](packages/visuals) | Tables, charts, forms, small tools, pictures and films inside answers |
| [`web`](packages/web) | Web search, page reading and claim checks for agents. No key needed |
| [`worktrees`](packages/worktrees) | Gives each session its own copy of the project, and one button to push the work |

## Develop

Needs Node 26.15.1 or newer.

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

To add a plugin, run `pi-roam plugin new packages/<name> --name tung.<name> --description "…"`, then `npm install` here.
This also adds it to the running Pi. After edits, press **Apply** on the Plugins page.
