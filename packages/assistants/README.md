# Assistants

Your assistants, a press away on every page. Alfred, a butler, is the first and for now the only one.

- **Press his face**, beside your name, on a phone at the end of the bar at its foot, or Cmd+I (Ctrl+I). He opens over what you are doing, as a popup that grows out
  of him and shrinks back into him; on a phone the bar stays in use under it. A press beside it, on him, Back or Escape closes him, and so does going to another app. The first press makes his session; it is one conversation that goes on for good.
- **He knows what you look at:** the page, the session on it, and the words you had selected when you called him.
- **You say what he may do**, under **Permissions** in his menu: give sessions work, write in other sessions, change settings, delete, write to other people. Each is Free, Ask me
  or Never; at first the last two are Ask me. A call that needs your yes stops and waits for it, by Pi's own card, which only an Admin answers. It is judged by Pi's own tools and the usual commands
  (`abilities.ts`). Whatever no rule can see, such as a button he presses in a browser, he is told (`persona.ts`): that is his word, not a lock. In Pi he is an agent with a role as any,
  Admin at first, which you can see and take back in Pi's Share.
- **He looks after sessions for you.** Ask him to have something done: he gives a session the job under his name and hears when it has answered, failed or asked something. He checks it, answers it, sends it back
  (three times at most by himself), and tells you once it is done or he needs you. What you write there yourself he stays out of. His room says how many he looks after.
- **He remembers** on one page, "What Alfred remembers" (Memory, in his window and his menu). It is in all he does; you can change it.
- **He reminds you** by the Automation plugin, where it is on. With Notify, what he says then reaches your phone.
- **He has a room at the top of Coding's sidebar**, with what he does or says in a bubble beside him, and in his hand how things stand: tea while he
  is free, a covered tray while he works, the cover up and a letter on it once he has an answer you haven't seen, the cover on the floor when something failed. At night (23 to 6) he
  dozes. Where the sidebar isn't in sight the bubble comes out of his face in the bar for a moment. With less motion asked for he stands still.
- **His menu has Memory, Permissions and Settings alone.** He isn't finished with, renamed, moved or handed on, so nothing offers it (`its-acts.tsx`). Pi itself still allows it: were he
  archived by some other way, his face brings him back.

## Another assistant

A file like `alfred.ts` (`character.ts` says what is in it: an id, a name, who he is, his lines, his look in rows of letters) and a line in `cast.ts`. He gets
a session, a memory, a room and a face in the bar of his own. All else is the same for each, and nothing else names one of them.

## How it works

Each is an ordinary session of Pi's at its top, Private to you. Nothing of the plugin's stands in it but his memory: his agent asks the server whose session it is (`Whose`). So saving, going on after a restart and summarizing what is long ago are Pi's (Durable), as are his
tools, his model (that of new sessions; change it under his message box) and his rights as an agent of his own.

| File | |
| --- | --- |
| `character.ts`, `alfred.ts`, `cast.ts` | What makes one assistant another, and who there is |
| `server.ts`, `store.ts` | Makes his session, his memory and his rights, once for each owner; finds one that is his already |
| `worker.ts`, `persona.ts` | What his agent is told, what you look at, and the calls that wait for a yes; each session's word of how a run ended |
| `abilities.ts`, `permissions.tsx` | What a call is, by the kinds you have a say in, and the sheet you say it on |
| `caring.ts`, `caring-tools.ts` | The sessions he looks after: what he gives them, and what he hears. What ended while Pi was off he hears as it starts |
| `assistants.tsx`, `place.ts`, `to-write.ts`, `looking.ts` | The faces in the bar, the window, what he is told of the page |
| `room.tsx`, `figure.tsx`, `face.tsx`, `props.ts`, `bubble.tsx`, `mine.ts` | The rooms, the drawings, what he says |
| `its-acts.tsx` | What can be done with him |
| `own-face.ts`, `own-acts.ts`, `speaks-to.ts`, `archive-holds.ts` | Copies of what Studio, Notify and Replies offer |

Without Studio he has his face in the bar, his room and his window alone, and Pi's whole menu; without Notify no reminder leaves the page. Only the owner of a Pi has assistants.

`ALFRED_SHOTS=<folder>` keeps the browser test's screenshots.
