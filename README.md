# Pi Roam plugins

Our plugins for [Pi Roam](https://pi.dev), one per folder in `packages/`. Each has its own name (`tung.<name>`), version,
changelog and tests.

| Plugin | What it does |
| --- | --- |
| [`tung.assistants`](packages/assistants) | Your assistants, a press away on every page, Alfred the first: they see what you look at, remember, remind you, and work in any session under their own name |
| [`tung.claude-agent`](packages/claude-agent) | Claude as a model provider through Anthropic's Claude Agent SDK: the Claude Code on this machine answers with its own sign-in, Pi carries out the tools. For the owner's own sessions |
| [`tung.coordinator`](packages/coordinator) | One conversation for all of a piece of work: it hands each part to a thread, a session of its own, and shows which work, wait for you or are done. Mario Zechner's plugin, taken over |
| [`tung.dictation`](packages/dictation) | One microphone beside Send: press it to speak the message, on a locked phone too where the phone allows it; hold it to talk with the agent and hear its answers. All on the machine Pi runs on. Its voice mode is built on [Mario Zechner's](https://github.com/badlogic/pi-roam-voice) |
| [`tung.drive`](packages/drive) | An agent starts the project's own app apart from everything else, uses it as a person does, and keeps a picture of each step and a film. Off since 28 Dec 2026: the skill `proof` does it |
| [`tung.limits`](packages/limits) | No session stands still: every command has a limit and ends with all it started, a model or tool that gives no sign of life is ended, and what takes long says so |
| [`tung.next`](packages/next) | A hand-drawn arrow at the best thing to press next, anywhere in Pi, whichever plugin it belongs to |
| [`tung.notes`](packages/notes) | A note of your Obsidian vault in a coordinator, a project or a session: the file itself, read as it is now and kept by the vault's own rules |
| [`tung.notify`](packages/notify) | Your phone tells you when something needs you or is done, with Pi closed too: Web Push from Pi's own server, no account with anyone |
| [`tung.replies`](packages/replies) | Suggested replies above the message box after each answer; a press sends one |
| [`tung.selection`](packages/selection) | A menu at the text selected in a conversation: reply to it by voice, quote it, discuss it in a new session, copy it, link to it |
| [`tung.studio`](packages/studio) | A simpler way around Pi and a calmer look: the apps on every page, a Home of what needs you, a creature for every session |
| [`tung.titles`](packages/titles) | Short session titles, written by a cheap model after the first answer and checked after the second |
| [`tung.tutor`](packages/tutor) | A Socratic tutor with skill levels worked out from graded answers, and spaced review |
| [`tung.visuals`](packages/visuals) | Answers drawn in the reply: tables, charts, drawings, forms and small tools, with OpenUI's Intelligent UI, and pictures and films |
| [`tung.web`](packages/web) | Agents search the web, open pages, PDFs and GitHub addresses as clean text and check claims against sources: at once, without a key, and with Google where Antigravity is signed in |
| [`tung.worktrees`](packages/worktrees) | A copy of the project for each session, ready at once with its dependencies, and one press to put its work on main or in a pull request |

## Develop

Needs Node 26.15.1 or newer (Pi Roam's own requirement).

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

New plugin: `pi-roam plugin new packages/<name> --name tung.<name> --description "…"`, then `npm install` here. It is
added to the running Pi as a source; after edits, press **Apply** on the Plugins page.
