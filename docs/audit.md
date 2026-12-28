# Screen audit, 25 December 2026

We checked every screen and interaction in [`walk.md`](walk.md) against [`look.md`](look.md), at phone and desktop size, light and dark, in Safari's and
Chrome's engines. Nearly everything found was fixed, and `studio/test/pages.test.ts`, `studio/test/asks.test.ts`,
`studio/test/around-field.test.ts` and `visuals/test/end.test.ts` keep it that way. This file lists only what is still open. The full list of findings is in this
file's Git history.

## Left as it is

| What | Why |
| --- | --- |
| A session with an open question looks asleep in the sidebar, but awake on Home | Pi's rows don't say it, and each would have to ask the Inbox. The bar's count shows it |
| An open sheet in the Inbox closes on reload | Pi keeps that on the page only |
| A past request ends in a pill, "You already answered" | It explains why there is no button |
| The answer to a question shows in its line and again as a message | The message is what the agent was told, and it can be far away in a long chat |
| "Queued (steer)" under a message | Pi's word, and rarely there for long |
| Long file names take two rows in Changes, on phones under 400 wide | Pi's own |
| "Global" shows twice at the top of Global's Settings | The second is Pi's word for its kind |
| In Settings, nothing on hover says a place's name can be renamed | Pi's own |
| Next's arrow can point at little on a page that is no longer available | Minor |

## Only Pi can fix

- **Lost typing:** what you type in the third of a second after starting a session is lost, because the old field closes before the new one is ready. It also
  happens with our plugins off (`plugins/coding/start-composer.tsx`, `send`; `plugins/transcript/composer.tsx`, `DraftRoot`).
- **Signed out** is a small title in the corner of an empty page. Studio only loads after sign-in.
- **Changes on a phone** scrolls long lines sideways and cuts folder names to "s…".
- **The model picker** repeats the provider's name beside each model.
- **Two past requests can read the same.** If the session that asked is gone or closed to you, the Inbox shows the project's name instead. The reason
  is one press away.

## Not checked

- A real iPhone: keyboard, hold and text selection. A real microphone.
- Firefox, larger text, a bad connection, a machine over SSH.
- A second person: Viewer and Editor screens (except a project's home), a chat between two people, two pages at once on Settings, Tutor or projects.
- An empty Pi's first start, a plugin that fails to load, Session info, Radius signed in.
- Reduced motion in a session, drawing on a board, dragging a session or a view by hand, the keyboard over fields in most sheets.
- Pressing Apply.
