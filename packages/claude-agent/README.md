# Claude Agent SDK

Adds Claude as a model provider through Anthropic's
[Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview). The Claude Code on this machine answers with its own sign-in,
and Pi runs the tools. Pi's own Anthropic provider stays as it is.

## Use it

1. Sign in to Claude Code on the machine Pi runs on: `claude auth login`, or with `--console` for an API key. Skip this if you
   already use it.
2. In Pi: **+ New → Model provider → Claude Agent SDK → Make**. If you aren't signed in, the sheet shows the command and waits.
3. Pick a model under **Claude Agent SDK** in the model picker. To use it for every new session, set it in Session defaults.

You can also start Pi with `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) or `ANTHROPIC_API_KEY`. A key helper
(`apiKeyHelper`) doesn't work, because Claude Code's settings are ignored.

**Moving from Pi's Anthropic provider:** make this one, set it in Session defaults, and switch your open sessions to its models.
Only then remove the old one. A session still set to it gets no answers.

## How it works

One Claude Code process runs per conversation, but Pi's loop is in charge.

- Claude gets Pi's prompt as its system prompt. Claude Code's own tools, settings, hooks, memory, skills and MCP servers are off.
- Claude sees Pi's tools through a tool server that runs nothing itself. When Claude calls a tool, Pi runs it under its own
  permissions and returns the result. Claude sees one conversation, so its prompt cache works.
- A process ends after five idle minutes, and at most six run per session. It resumes from Claude Code's session file, also after a
  Stop or a restart of Pi.
- If the conversation differs from Claude Code's copy (compacted, edited or started on another model), it is written out again.
  That one request doesn't use the cache.
- Stop ends the process at once. It never outlives Pi.

Models, context sizes and prices are Pi's, updated from pi.dev every four hours. Opus 4.6 and Sonnet 4.6 are limited to 200,000
tokens here, because more costs extra on some plans.

## Compared with Pi's own provider

Measured on 25 December 2026 with Claude Haiku 4.5, thinking off, on one Mac:

| Ten steps with one tool call each | This provider | Pi's own |
| --- | --- | --- |
| Time per step, with the tool | 1.73 s | 1.63 s |
| Extra tokens | about 350 once, 2 or 3 a step | none |
| Cache, 15,000 tokens of prompt | 15,074 written at the first step, then all read, about 880 written a step | not measured on the plan |

A process uses about 160 MB of memory and starts in a quarter to half a second. On a plan, Claude Code keeps the cache for an hour.
Anthropic's list price for that is higher than for five minutes.

**Costs** in Pi are Anthropic's list prices. A plan isn't billed for them, but they count towards its limits. If you reach a limit,
the chat says so and when it ends.

## What the terms say

From Anthropic's [legal and compliance page](https://code.claude.com/docs/en/legal-and-compliance) and
[the SDK's overview](https://code.claude.com/docs/en/agent-sdk/overview), read on 25 December 2026:

- You may sign in to the unmodified Claude Code with your own subscription.
- Developers may not offer claude.ai sign-in or its limits in their product, send requests for others with a plan's sign-in, or
  collect, store or pass on a sign-in. Products should use API keys.
- "Advertised usage limits … assume ordinary, individual usage of Claude Code and the Agent SDK."

So this plugin is for your own use, on your own machine:

- It runs the unmodified `claude` program and only asks whether it is signed in. It never signs anyone in, and never reads, stores
  or passes on a sign-in.
- Only an owner of the Pi can add it. It answers only in sessions where nobody but an owner can write.

This is our reading. Anthropic hasn't approved this plugin, and the terms can change. Don't offer it to others.

## Limits

- It doesn't answer in sessions where someone else can write. It says so instead.
- Claude Code adds a few notes of its own: its folder, the system, the date and where it saved a picture. Pi's prompt says that the
  folder isn't where the tools work.
- You can't warm the prompt cache or choose how long it lasts.
- Changing the model, thinking level or prompt means Claude reads the conversation again without the cache.
- It doesn't read your Claude Code settings or show your plan's usage.
- No Windows.

Claude Code stores conversations in `~/.claude/projects/`, in folders ending in `not-where-your-tools-work`. The plugin deletes the
ones it no longer needs, and all of them a week after their last use. Its own notes in `~/.cache/pi-claude-agent` contain no
conversation text.

## Install

Run `npm install --ignore-scripts` at the top of the repository. It pins `@anthropic-ai/claude-agent-sdk` 0.3.358, about 340 MB
including a copy of Claude Code that the tests use. Pi needs no restart.

The SDK is under Anthropic's [commercial terms](https://www.anthropic.com/legal/commercial-terms). None of it is copied here. We read
[`pi-claude-bridge`](https://www.npmjs.com/package/pi-claude-bridge) (MIT) first, but took no code from it.

## Tests

They run the SDK's real Claude Code against a fake Anthropic server with a made-up key, so no sign-in is used. `CLAUDE_AGENT_REAL=1`
also runs `test/real.test.ts` with your sign-in, about thirty requests to the smallest model. `CLAUDE_AGENT_SHOTS=<folder>` keeps
screenshots, `CLAUDE_AGENT_BESIDE=studio` runs Studio alongside.
