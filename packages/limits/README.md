# Limits

Makes sure nothing an agent waits for can hang forever.

| What | Limit | Then |
| --- | --- | --- |
| A bash command | 10 minutes, or its own `timeout`, at most an hour | It ends with everything it started, and the agent is told |
| A model that sends nothing | 10 minutes | It is asked again. The second time in a row, the run ends and says so. Send a message to go on |
| Another tool that shows nothing | 15 minutes | Only that tool ends, and the agent is told why |
| A tool that ignores that, or your Stop | 30 seconds more | The session's worker restarts and goes on where it was |

- Ending a command also ends its servers, browsers and background processes, so no port or lock is left. **Stop** does the same.
- This covers every session, its subagents and its scripts.
- After a minute, a quiet line above the message box says what is running, such as "Runs tests, 3 min". It shows only if there is room.

There are no settings.

## What it leaves alone

- Waits with a known reason: your answer, an approval, a set time, a retry, subagents (which have their own limits).
- Background processes, such as a server, from a command that ended normally. Exception: a test browser whose test is gone.
- Terminals, and anything no agent of the session started. It touches no files.

## Good to know

- An agent can't read your message while a command runs. It gets it when the command ends, or at once if you press Stop. Run longer
  commands in the background.
- Child processes are found by checking the process list now and then. One that detaches in its first moments, before it is seen, is
  left running.
- Background processes have no limit.
- Pi restarts a worker after a second, and waits longer each time within the hour, up to 10 minutes.
- Pi itself ends an agent's script that waits for nothing.
- On Windows, Pi ends the command, but child processes aren't looked for.

## Develop

| File | Job |
| --- | --- |
| `rules.ts` | The limits |
| `processes.ts`, `guard.ts` | Find what belongs to a command, follow it and end it |
| `silence.ts`, `runs.ts` | Spot a hanging run and end it |
| `worker.ts` | Connects these to Pi's hooks (`HarnessPlugins`, `ToolTask`, `GenerationTask`) |
| `long.ts`, `long-run.tsx`, `in-row.ts` | The "Runs tests, 3 min" line. Pi has no slot there, so `in-row.ts` finds a place |

`test/commands.test.ts` and `test/silence.test.ts` run things that never end, on a real server. `test/ten.test.ts` does it in ten sessions at
once. `LIMITS_RUN_MINUTES=60` keeps that going for an hour.
