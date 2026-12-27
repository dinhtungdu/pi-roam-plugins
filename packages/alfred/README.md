# Alfred

Your one assistant, a press away on every page.

- **Press his face**, beside your name, or Cmd+I (Ctrl+I). He opens over what you are doing, on a phone as the whole screen, and Back or Escape
  closes him. The first press makes his session; it is one conversation that goes on for good.
- **He knows what you look at:** the page, the session on it, and the words you had selected when you called him.
- **He may do anything here** (Admin in all of Pi, which you can see and take back in Pi's Share): open things, start sessions, talk to other agents, change
  settings. What he writes into another session stands there under his name and face.
- **He asks first** before he deletes something for good or reaches another person. Pi's own tools and the usual commands for it stop and wait
  for your yes (`asks-first.ts`). Whatever no rule can see, such as a button he presses in a browser, he is told to ask about (`persona.ts`): that is his word, not a lock.
- **He remembers** on one page, "What Alfred remembers" (the book in his window). It is in all he does; you can change it.
- **He reminds you** by the Automation plugin, where it is on. With Notify, what he says then reaches your phone.
- He walks while he works, and has a blue dot when he answered and you haven't seen it.

## How it works

He is an ordinary session of Pi's at its top, Private to you. So saving, going on after a restart and summarizing what is long ago are Pi's (Durable), as are his
tools, his model (that of new sessions; change it under his message box) and his rights as an agent of his own.

| File | |
| --- | --- |
| `server.ts`, `store.ts` | Makes his session, his memory and his rights, once for each owner |
| `worker.ts`, `persona.ts`, `asks-first.ts` | Who he is, what you look at, what waits for a yes |
| `alfred.tsx`, `looking.ts`, `face.tsx` | His face in the bar, his window, what he is told of the page |
| `own-face.ts`, `speaks-to.ts` | Copies of what Studio and Notify offer: his face in place of a creature, his reminders on the phone |

Without Studio he has his face in the bar and his window alone; without Notify no reminder leaves the page. Only the owner of a Pi has him.

`ALFRED_SHOTS=<folder>` keeps the browser test's screenshots.
