# Orbs

Starts a session in a fresh [Amp Orb](https://ampcode.com/docs/orbs). Pi and its agent stay on this Mac. The session's commands, files
and terminals are in the orb.

- **Start one:** choose the machine **Amp Orb** where a new session works, with **Change folder**. That one press is enough: there is no folder to pick. Each session gets a fresh orb of its own, and each costs money.
- A place's default location can be **Amp Orb** too. Then every new session there starts one, also those an agent makes.
- The message is sent at once and the agent begins. Its tools wait until the orb is up, about a minute.
- If the project has an executable `.agents/setup`, as Amp's own projects may, it runs before the agent's first command, for 10 minutes at most.
  It runs in every new Orb: Amp's snapshots, which would save that, are only for Amp's projects. `.agents/resume` isn't run.
- With no project it is an empty folder in the orb, as a scratch folder is on this Mac.
- The project is cloned to `~/workspace/repo`, as Amp does, from its `origin`, at the branch this Mac has checked out, on a new branch of its own (`pi/orb-…`). What isn't
  pushed doesn't come along.
- **In the session**, **Orb** stands under the message box. Press it to read more, or to open the orb at Amp.
- If the orb doesn't start, it says **No orb** and why. The session never moves to this Mac by itself: you choose that there.

It needs the [`amp`](https://ampcode.com/docs/cli) command on this Mac, signed in. Without it an orb doesn't start, and the session says so.

## Whose sign-ins are in an orb

**Amp signs its own `amp` and `gh` in inside every orb, as you.** So any command Pi's agent runs there can use them: it can push to your
GitHub repositories and spend your Amp credit. That is also how private GitHub repositories are cloned. No sign-in of Pi's or of this Mac
goes there.

An orb can't reach your devices: it isn't on your tailnet, and every connection is opened from this Mac.

## What it costs

- An `a1.small` Orb: $0.17 an hour at list price, by the minute, only while it is awake. Amp's plans include some hours.
- **Settings → Things → Amp Orb** has other sizes, for new Orbs. With Amp Orb picked for a session, the size after the model is for that one
  session alone. Only Pi's owner can change either.
- One short turn of Amp's own agent for each orb, as Amp starts none without a message: about $0.12 of the plan's agent usage when tried.
- `amp usage` shows what is left.

## Awake and asleep

Amp pauses an orb 20 minutes after the last request to it.

- While a command runs, the plugin asks every four minutes, so the orb stays awake however long it takes.
- With nothing going on it asks nothing, and the orb sleeps. The next command wakes it.
- What a terminal prints keeps it awake for half an hour after you last did something there. After that a program left running sleeps with the
  orb, and goes on when the orb does.
- Opening the session, its files or its changes wakes it too, if Pi has to read something there.

Archiving the session archives the orb's thread at Amp within ten minutes, which pauses it at once. Restoring brings it back. **Amp deletes an
orb nobody used for 30 days, so push what you want to keep.**

## How it works

Pi's own program for remote machines (`pi-env`) runs in the orb, behind an Amp portal: a private address only your Amp account can open.
Portals cut long connections several times an hour, so both ends count bytes and ask again for what is missing (`link.ts`, `bridge.ts`).
Pi's pings never cross it, as each would keep the orb awake.

While the orb starts, `AGENTS.md` and skills are read from the project's folder on this Mac (`starting-env.ts`), as the agent's first step
needs them.

What passes the portal passes Amp's servers.

## With other plugins

With [`tung.worktrees`](../worktrees), a session in an orb gets no worktree: the orb is thrown away as a whole. `worktrees.ts` holds a copy of
that plugin's contract, and a test compares the two. Nothing here is for other plugins.

## Develop

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`. Tests never call Amp: `test/amp.mjs`
stands for the command and `test/portal.ts` for the orb, and it cuts, sleeps and asks for sign-ins as Amp's do. `ORBS_SHOTS=<folder>` keeps
screenshots.
