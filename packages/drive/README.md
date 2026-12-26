# Drive

A session's agent starts the project's own app apart from everything else and uses it as a person does, with a picture of each step
and a film of the way.

- **Every kind of project**: a page, a command line tool, a service, a library. How it starts is read from the project's own files, and
  what worked is remembered for the next time. Nothing to set up.
- **Apart**: the app runs in a throwaway copy of the files, with an empty home, a port of its own and made-up data. Your keys, your
  settings, your browser and your running programs stay out of its reach.
- **As a person**: it presses, types, scrolls and answers by what stands on the screen, on a phone's or a desktop's size, light or dark.
  A command line gets a real terminal.
- **To look at**: a picture for each step, a film with a dot where it pressed, small enough to send, and what happened underneath: the
  request that left, the row that is there, the error nobody saw.
- **Nothing stays**: with the agent's turn, a stop, a limit, a crash or a restart of Pi the app is gone, its browser and its files too.

There is nothing to press: agents have it by themselves. In a place's Settings, under **Agent tools**, **Use an app** switches it off.

## What it needs

On the machine the session works on: Node 22.18 or newer (Pi's own on this one), and for pages and pictures a Chromium that is there
already: Playwright's, else Chrome, always with a profile of its own. For films ffmpeg. What is missing is said, with how to add it, and
never fetched by itself. Without a browser a command line, a service and a library are still used, without pictures.

## How far apart

| | macOS | Linux |
| --- | --- | --- |
| Files: ignored ones, `.env` and keys are left behind, dependencies come along | yes | yes |
| None of your settings in its environment, an empty home | yes | yes |
| The page reaches this run's own app and nothing else | yes | yes |
| The app reaches no internet, and no program that ran before it | yes | only programs that heed proxy settings |
| It writes only to its copy and the system's temporary folder, and can't read your keys, mail or Pi's data | yes | no |

`doctor.apart` says which it was: `closed` or `open`.

## Good to know

- The copy is of the files as they are when it starts. After a change, start again. With `at` it is of a commit, so the same steps show a
  fault before its fix and after.
- Ready means it can be used: the page shows something and answers well, the service answers, the prompt waits. Not that a port is open.
- One app at a time on a machine; another session hears that it is busy. An app nobody used for 10 minutes ends, and any after an hour.
- What a project has installed comes along: `node_modules`, and Python's `.venv`, set right for the copy. An install that only points to the
  project (`uv sync`, `pip install -e`) would run the files beside the copy otherwise, and show a fault as mended before its fix. A command that
  names the project's folder gets the copy's for the same reason.
- A page that asks for the microphone or the camera gets a made-up one, a beep each second, without a question. Never the machine's own.
- What needs a real account, a payment, a message to someone or a real device can't be tried, and the agent is told to say so.
- Runs are kept for two weeks, 30 at most, in Pi's scratch folder on that machine. What looks like a secret is left out of the words.
- A repository with 80,000 files of dependencies takes about 20 seconds to copy, less on a quiet machine. On a Mac the copy takes no space.
- The name of the machine's account is no secret to an app: one that greets you by it does so in the pictures too.

Not yet: containers (a compose file is only pointed out), Windows machines, choosing a file to upload, dragging, Safari, and a question of
the browser's own ("Delete this?") in a picture; it is there in words.

## For agents

`tung__drive__app__find`, `__start`, `__use` and `__stop`. A plan says what a person touches, what to run before, what is kept running and
what shows that it is there. Steps name things as they stand on the screen: `{ press: "Save" }`, `{ type: "Ann", into: "Name" }`,
`{ run: "todo add milk" }`, `{ request: "/health" }`, `{ wait: "Saved" }`, `{ look: "rows", at: "data/app.db", query: "…" }`. The first that
can't be done ends the round and says what is there instead.

## For other plugins

`contract.server.ts`: `Drive` for a session, by server code: `find`, `start`, `use`, `record` and `stop`. `record` answers all of a run:
each step with what was done, what came and went on the screen, what happened underneath and its picture, and the film; all files on the
session's machine, by their whole paths. They are cleared away after two weeks: copy what is to stay. `over.left` is how many processes
stayed behind: 0. It checks no caller. What a plugin starts goes on until it stops it, or until it is idle; what an agent starts ends with
its turn. It needs no other plugin of ours.

## What it builds on

Pi's machines (`reachMachine`, each command through its `ExecutionEnv`), its scratch folder, its agent tools with their switches in
Settings (`toolSwitches`), and its hook at a turn's end. Pi's terminals are yours, with your home and settings, and no plugin can open one, so
the terminal here is its own. Pi has no browser for agents.

## Develop

`hands/` is a program of its own that runs on the session's machine with nothing but Node; Pi puts it there. `main.ts front` is the command
Pi holds, and with its end, however it ends, the run behind it (`run.ts`) clears up. `apart.ts` is the copy and the walls, `processes.ts`
whose a process is and its end, `browser.ts` and `page.ts` the browser and what a person does at a page, `terminal.ts` and `screen.ts` the
terminal, `film.ts` the film. On Pi's side `find.ts` reads how a project starts, `hands.ts` holds the runs, `machine.ts` reaches the machine.

`npm run format`, `npm run check` and `npm test`; the tests that start apps need PI_ROAM_BROWSER_TESTS=1 and a Chromium in Playwright's folder.
`DRIVE_SHOTS=<folder>` keeps their pictures and films, `DRIVE_PI=1` also drives Pi Roam itself with this plugin in it.
