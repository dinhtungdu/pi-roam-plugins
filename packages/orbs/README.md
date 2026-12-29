# Orbs

Runs a session in a fresh [Amp Orb](https://ampcode.com/docs/orbs). Pi stays on this Mac. Commands, files and terminals are in the Orb.

Needs the [`amp`](https://ampcode.com/docs/cli) command on this Mac, signed in.

## Use

- **Start:** on the start page, **Change folder → Amp Orb**, then send. Each session gets its own Orb.
- **Back:** **Change folder → This device** (or any machine) is one press too: in a project its folder there, even where the
  project's default is Amp Orb; outside a project a new scratch folder.
- **Project:** its `origin` is cloned to `~/workspace/repo`, on a new branch `pi/orb-…`. Push from this Mac first: only pushed work is cloned.
- **No project:** the session works in `~/workspace`.
- **Setup:** an executable `.agents/setup` runs before the agent's first command, for 10 minutes at most. `.agents/resume` isn't run.
- **Size:** next to the model for one session, or in **Settings → Machines → Amp Orb** for all. Starts at `a1.small`. Only Pi's owner can change it.
- **Status:** the **Orb** label under the message box. If an Orb fails, it says why and offers this Mac.
- **Done:** archive the session. Its Orb is archived within ten minutes.

Amp Orb can also be a project's default location. Then every new session there starts an Orb, including those agents make.

## Good to know

- **Amp signs `amp` and `gh` in as you in every Orb.** The agent can push to your repositories and spend your Amp credit.
- An Orb can't reach your devices. This Mac opens every connection, through Amp's servers.
- An Orb costs $0.17 an hour (`a1.small`) while awake, plus one short turn of Amp's agent to start it, about $0.12. Plans include some of both.
- It sleeps 20 minutes after the last request. A running command keeps it awake; a server left running doesn't.
- Opening the session, its files or its changes can wake it.
- Amp deletes an Orb after 30 unused days.

## How it works

Pi's remote program (`pi-env`) runs in the Orb behind an Amp portal, which only your Amp account can open.

- `link.ts`, `bridge.ts`: portals drop long connections, so both ends count bytes and resend what is missing. Pi's pings stay local, or the
  Orb would never sleep.
- `keeper.ts`: starts, clones, reaches and archives Orbs. "Amp Orb" in the picker stands for a new one; each session's own is a second machine.
- `starting-env.ts`: while the Orb starts, `AGENTS.md` and skills are read from this Mac. The agent's commands wait.
- `one-press.tsx`, `place-first.tsx`, `just-the-orb.tsx`, `menu-words.tsx`: skip Pi's folder step and its words, which Pi has no
  setting for. Where an orb is a project's default, the menu calls it "Amp Orb" under "<project>'s default", not a scratch folder.

[`tung.worktrees`](../worktrees) makes no worktree in an Orb, and hides its switch while Amp Orb is picked. `worktrees.ts` and `start-away.ts` copy its
contracts; a test compares them. Nothing here is for
other plugins.

## Develop

From the repository's top: `npm install --ignore-scripts`, `npm run format`, `npm run check`, `npm test`. Tests use a pretend `amp` and Orb
(`test/amp.mjs`, `test/portal.ts`). `ORBS_SHOTS=<folder>` keeps screenshots.
