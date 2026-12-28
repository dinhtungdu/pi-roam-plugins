# Drive

Lets an agent start the project's own app in isolation and use it like a person, with a picture of each step and a film.

Off since 28 December 2026: the skill `proof` does this now.

- **Any project:** a web page, command line tool, service or library. It works out how to start it from the project's files and
  remembers what worked.
- **Isolated:** it runs in a temporary copy, with an empty home, its own port and made-up data.
- **Like a person:** it presses, types and scrolls by what is on the screen, at phone or desktop size, light or dark. Command line
  tools get a real terminal.
- **Evidence:** a picture for each step, a film with a dot at each press, and what happened underneath, such as requests, database
  rows and errors.
- **Clean:** the app, its browser and its files are gone when the agent's turn ends, or after a stop, crash or restart.

Agents use it by themselves. To turn it off: a place's Settings, **Agent tools**, **Use an app**.

## Needs

On the session's machine: Node 22.18 or newer, a Chromium for pages and pictures (Playwright's, else Chrome, with its own profile),
and ffmpeg for films. If something is missing, it says how to add it and never installs it. Without a browser, command line tools,
services and libraries still work, without pictures.

## Isolation

| | macOS | Linux |
| --- | --- | --- |
| Leaves out ignored files, `.env` and keys; brings dependencies | yes | yes |
| Empty home, none of your environment settings | yes | yes |
| The page reaches only this app | yes | yes |
| The app can't reach the internet or programs already running | yes | only programs that follow proxy settings |
| Writes only to its copy and the temporary folder; can't read your keys, mail or Pi's data | yes | no |

`doctor.apart` says which you got: `closed` or `open`.

## Good to know

- The copy is taken at the start, so start again after a change. `at` uses a given commit, which lets you compare before and after a
  fix.
- "Ready" means usable: the page shows something, the service answers, the prompt waits.
- One app at a time per machine. It ends after 10 idle minutes, or after an hour.
- `node_modules` and Python's `.venv` come along, adjusted for the copy. Without that, installs that point to the project (`uv sync`,
  `pip install -e`) would run the original files. Commands that name the project's folder get the copy's.
- The microphone and camera are fake, with a beep each second.
- It can't test real accounts, payments, messages to people or real devices. The agent is told to say so.
- Runs are kept for two weeks, at most 30, in Pi's scratch folder. Likely secrets are removed from the text.
- Copying 80,000 dependency files takes about 20 seconds. On a Mac the copy takes no space.
- The app can see the machine's account name, so it may show up in pictures.

Not supported: containers (it only points out a compose file), Windows, file uploads, dragging, Safari, and pictures of the browser's
own dialogs (their text is recorded).

## For agents

`tung__drive__app__find`, `__start`, `__use` and `__stop`. A plan says what a person touches, what to run first, what keeps running and
how to tell it is ready. Steps use names from the screen: `{ press: "Save" }`, `{ type: "Ann", into: "Name" }`, `{ run: "todo add milk" }`,
`{ request: "/health" }`, `{ wait: "Saved" }`, `{ look: "rows", at: "data/app.db", query: "…" }`. If a step fails, the round stops and says
what is there instead.

## For other plugins

`contract.server.ts` has `Drive`, for server code: `find`, `start`, `use`, `record` and `stop` for a session.

- `record` returns the whole run: each step with what was done, what changed on screen, what happened underneath and its picture, plus
  the film. Files are full paths on the session's machine and are deleted after two weeks, so copy what you need.
- `over.left` is how many processes were left behind. It should be 0.
- It doesn't check who calls.
- An app a plugin starts runs until the plugin stops it or it is idle. One an agent starts ends with its turn.

It needs no other plugin of ours.

## Develop

It uses Pi's machines (`reachMachine` and `ExecutionEnv`), scratch folder, agent tools (`toolSwitches`) and turn-end hook. It has its
own terminal, because plugins can't open Pi's. Pi has no browser for agents.

- `hands/` runs on the session's machine and needs only Node. `main.ts front` is the command Pi holds; when it ends, `run.ts` cleans
  up. `apart.ts` makes the copy and the isolation, `processes.ts` tracks and ends processes, `browser.ts` and `page.ts` drive the page,
  `terminal.ts` and `screen.ts` the terminal, `film.ts` the film.
- On Pi's side, `find.ts` works out how a project starts, `hands.ts` holds the runs, `machine.ts` reaches the machine.

Run `npm run format`, `npm run check` and `npm test`. Tests that start apps need PI_ROAM_BROWSER_TESTS=1 and Playwright's Chromium.
`DRIVE_SHOTS=<folder>` keeps pictures and films, `DRIVE_PI=1` also drives Pi Roam itself.
