# Web

Lets agents search the web, read pages as clean text and check claims against sources.

It works in every session with no key and no set-up. Settings: **Settings → Agent tools → Web**.

## Tools

In Code Mode, as `tung__web__tools`:

| Tool | Returns |
| --- | --- |
| `search({ query, count?, since?, sites? })` | Up to 10 pages, with the text that fits |
| `open({ url, raw? })` | A web page, PDF, or GitHub file, issue or pull request as clean text. The first 20,000 characters if it is long |
| `read({ page, from? })`, `read({ page, find })` | More of an opened page, or the places where some words appear. Doesn't fetch it again |
| `check({ claim, queries?, count?, since?, sites? })` | What pages say about a claim, passage by passage. The agent judges it |

A search also returns who answered (`by`), whether the text is the page's own or a summary (`words`), and why the first choice
didn't answer (`instead`). The chat shows the pages as links, and agents are told to link their sources.

Opened pages are kept for a week, for that session only, up to 40.

## Who sees your searches

Choose in the settings under **Search with**:

| | Who gets the query | Needs |
| --- | --- | --- |
| **Google, by Antigravity** (default where available) | Google, through your Antigravity sign-in. Exa if that fails | Antigravity's `agy`, signed in |
| **Exa, no key** (default otherwise) | Exa | nothing |
| Exa, Brave, Tavily or Perplexity, **your key** | Only that service, with no fallback | a key |

- **Pages are read from this machine.** Only the site itself knows.
- **Exa's** free search has [a rate limit](https://exa.ai/docs/reference/exa-mcp) without a stated number. Queries are
  ["used to improve our products and technology, including by training and fine-tuning models"](https://exa.ai/privacy-policy)
  (read on 26 December 2026).
- **Google's** staff may read queries. See below.
- Agents are told not to put secrets, private code or private names in a query or address. This isn't enforced.
- **Your key** is in Pi's vault. Pages, sessions, agents and command lines never see it.

## Google, by Antigravity

This runs [Antigravity](https://antigravity.google)'s own command line, unmodified, with your sign-in.

**What its [terms](https://antigravity.google/terms) and [FAQ](https://antigravity.google/docs/faq) said** on 26 December 2026.
Check again now and then:

- Allowed: "running the unmodified Antigravity harness through its supported interfaces", including "calling it as a tool or
  subagent from another harness" and "using the Antigravity CLI in headless mode".
- Not allowed: using its tokens in other software, using the harness "as a raw model proxy", and "sharing, pooling, or reselling
  individual entitlements across multiple users".
- "Google employees and contractors may access, view, review and use Interactions" to improve its products. You can change this in
  Antigravity's settings.

**How we stay within that:** it runs `~/.local/bin/agy` for one search at a time and never reads the sign-in. It works only in
sessions where nobody but Pi's owner can write. At most two run at once.

**It can only search.** Each run gets an empty folder and one tool, `search_web`. A hook blocks other tools and second searches, and
sets your exact query. All permissions are denied too. We asked the real one to run a command and read a file; it searched for
those words instead.

**Addresses come from the search, not the model.** A hook takes the raw results and ends the run before the model comments.
Google's redirects are followed one step, with the same safety rules as pages. The text is Google's summary and can be wrong, so
agents are told to open a page before stating a detail. `check` always reads the pages.

**It cleans up.** Each run is removed from your Antigravity list, with its folder, and writes no log. If Pi is killed during a
search, that run stays.

**It falls back to Exa** if `agy` is missing, signed out, over its limit, slower than 20 seconds or finds nothing. After a failure
it waits at least five minutes before trying Google again. Searches with a time range always use Exa, because Google can't be held
to one.

| Measured on 26 December 2026, one Mac | Google | Exa, no key |
| --- | --- | --- |
| A search | 8 to 11 s | 0.7 to 1.6 s |
| Of that, starting the program | 2.5 s | 0.4 s |
| Checking a claim on four pages | 18 s | 3 to 4 s |
| Tokens from your plan | about 850 | none |

It uses Antigravity's fastest model at low effort. If you prefer speed, choose **Exa, no key**.

## Safety

Each search and page runs in its own short-lived process, under Node's permission model:

- **No other programs, and no files** except its packages and an empty folder. It can't reach browser cookies,
  `~/.pi/agent/web-search.json`, keys in the environment or a signed-in `gh`.
- **Public addresses only.** This machine, your home network and reserved ranges are blocked by the actual address connected to, so
  redirects and odd names don't get around it.
- **Limits:** 25 seconds per page, 70 in total, 5 MB per page, 20 MB and 100 pages per PDF, 512 MB of memory. Stop ends it at once.
- **Page text is marked** with `<web-page from="…">` and a line that says it is never an instruction. A page can't fake the mark.
  Claude Haiku 4.5 ignored a malicious page in one test, but a mark is no guarantee.

## Limits

- No YouTube. The engine needs a key for it, and YouTube returns empty captions to a plain request.
- No pages behind a sign-in or that need scripts. It says so, and doesn't get around sites that block programs.
- GitHub: single files, issues and pull requests, not whole repositories. 60 issues an hour without a sign-in.
- No pictures or videos.
- Doesn't work behind VPNs that map sites to 198.18.0.0/15 (Surge, Clash with TUN). Those addresses count as internal.
- No multi-step research. You can build that on top.
- The engine's other features are off: its review page and server, model summaries, browser sign-in, Gemini, third-party readers
  such as Jina or Firecrawl, custom services and about thirty more search services.

## For other plugins

Any plugin's agents can use the four tools by the names above. Answer shapes are in `contract.ts`. There is nothing else to call,
and it needs none of our other plugins.

## Install

Run `npm install --ignore-scripts` at the top of the repository. It has one dependency, which brings about 120 packages. None of them
runs anything on install. Pi needs no restart for a new plugin.

## The engine

[`pi-web-access`](https://github.com/nicobailon/pi-web-access) by Nico Bailon (MIT) does everything except Google. It was made for
Pi's older extensions. We use it unchanged at exactly **0.49.0**. Only `engine/author.ts` calls it (`createStandaloneWebToolCore`).

To update: read what changed in the engine and its dependencies, set the version in `package.json`, run
`npm install --ignore-scripts`, then run `test/author.test.ts` and `test/engine.test.ts`. They fail where the new version no longer
fits. Then press Apply.

`npm audit` lists `domutils`, used by the HTML reader: a malicious page can keep it busy. The process is ended after 70 seconds.

We also read two other ports, including [`pi-roam-web-access`](https://github.com/fu5ha/pi-roam-web-access), but took nothing from
them.

## Tests

They need no network and never start the real `agy`. A local server plays the internet, a script plays Antigravity.
`WEB_SHOTS=<folder>` keeps pictures, `WEB_BESIDE=studio` runs Studio alongside.
