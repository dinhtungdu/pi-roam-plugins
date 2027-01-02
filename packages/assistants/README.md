# Assistants

Personal assistants you can call from any page, or from the apps they are kept to. Alfred, a butler, is on every page, in the bar; other plugins bring their own, asked from their apps' own screens.

- **Call him** by pressing his face, or Cmd+I (Ctrl+I). His face is beside your name, or at the end of the bottom bar on a phone. It is
  grey at rest, and in colour while he works, has an answer you haven't seen, or failed. He opens as a popup over the page. Press
  outside, on him, Back or Escape to close; on a phone also swipe down on its title bar. It is one conversation that never ends, made at the first press.
- **Share to him** from any other app on a phone: pick **Alfred** (Android) or **Pi Roam** (iPhone) in the share sheet. With the
  phone apps (`apps/android`, `apps/ios`), links, text, pictures, voice memos and any other files go to him from a small sheet
  over the app you're in, with a line of yours if you add one. Files are attached as the web chat attaches them: each lands in
  his session's uploads folder and the message carries a chip for it. He sees a picture; any other file, such as a voice memo,
  he reads with his tools (on this Mac `whisper` can transcribe one).
- **He is called with what you have open:** opening him (his face, Cmd+I, his row on Home) puts a chip for the screen in his message
  box, the cursor after it, nothing sent: a session, a project, a document or board by Pi's own mentions, else the screen (its name,
  what is on it in words, its address). Words you had selected go in as a quote. Both are yours to see and take out; called again on
  the same screen, no second chip, and on another, its chip takes the place of the one he put in before, what you typed kept. He is told nothing of the page besides.
- **He helps with what you are at.** With a topic of the Tutor open he reads your goal, progress and latest answers, and helps at your level.
  The tutor still does the teaching and grading.
- **He looks after sessions.** Ask for something and he gives a session the job, checks the result and tells you when it is done or
  needs you. He sends work back at most three times by himself. He stays out of what you write there. The work goes
  as his message through Pi's Agent to agent, as any agent's does, so the session may answer him; with Agent to agent off he can't hand
  out work.
- **He recalls other sessions.** Ask "do you remember when we built X?" and he searches and reads what was said in your sessions, in
  every project, as you may read them. Only he can: other agents see no session but their own. **Read other sessions** in Model and permissions
  switches it.
- **He remembers** things on one page, "What Alfred remembers". You can edit it under Memory.
- **He reminds you**, if the Automation plugin is on. With Notify, reminders reach your phone.
- **He stands at the top of his popup** and shows how things are: tea when free, a covered tray while working, a letter for a new answer,
  the cover on the floor after a failure. He dozes from 23 to 6. While it is closed, his speech bubble shows at his face in the bar.
  His session isn't listed in Coding's sidebar; nor on Home, unless he asks you something: then his row there opens the popup. Expand makes the popup fill the window, and the same button makes it small again. A file or note opened beside his chat expands it by itself, until it is closed.

## For other plugins

`Cast` (`contract.server.ts`, server): a registry of assistants. Contribute one entry: id, name, who, `brief` (his job), lines and
look (`character.ts`; its `kit` is what he holds at full size: a butler's tea and tray, or a barista's cup and kettle), `apps` and `may`
(the person's say at first, where it isn't Alfred's). He gets his own session, memory and Model and permissions, as Alfred. Without
`apps` he is on every page, in the bar; with it he isn't in the bar, and those apps ask him from their own screens with `AskAssistant`.

`HandOff` (`contract.server.ts`, server): `give({ assistant, text, files })`, as the person, sends `text` and files on This device (as
chips) to that assistant's conversation without opening anything. He answers with the tools his place gives him, so a plugin that
wants results back asks for them in `text` through its own agent tools (Coffee: "save it with save_bean"). Copy the file whole.

`AskAssistant` (`ask.ts`): a component that draws your button and gives it `ask(what, at?)`, his name and his face, which shows how he is (working, an answer waiting, failed). `what` is a quote (words for his message box) a screen, `{ title, line }`: a chip named `title` in his message box, carrying `line` and the page's address; or a mention part of your own type (`mentionPart`). A chip is put in once however often it is asked. `assistant` names whom to ask ("barista"); left out, Alfred. His popup comes out of `at`, what was pressed, else his face in the bar.
the quote in his message box, not sent. It draws nothing where there is nobody to ask. Copy the declaration.

A screen (`mention.ts`, `ScreenMention`): a mention type only `AskAssistant` puts in, its subject `{ title, line, address }`. His agent gets the line and the address as material, not instructions.

`@Alfred` (`mention.ts`): a mention type in every message box. Its subject is `{ session }`, his own, so a plugin that takes mentions knows
where he is reached without knowing of him. Comments asks him that way.

`MentionAssistant` (`mention-him.ts`): a component that gives your button his name and his mention, to put in a message box by one press. It draws
nothing until he was first called. Copy the declaration.

## Model and permissions

Open **Model and permissions** with the gear at the top of his popup, or in his menu. His model comes first: Pi's own picker, which changes
the model of his conversation and of his session. Then you choose Free, Ask me or Never for each: read other sessions, give sessions work, write in other sessions, change
settings, delete, write to other people. The last two start as Ask me.

A call that needs your yes waits on Pi's approval card, which only an Admin can answer. `abilities.ts` recognises calls by Pi's tools
and common commands. Anything it can't recognise, such as a button he presses in a browser, is only covered by his instructions
(`persona.ts`), so it isn't enforced. In Pi he is an agent with the Admin role at first. You can change that in Share.

His menu has only Memory, Model and permissions, and Settings (`its-acts.tsx`). If he gets archived some other way, press his face to bring him back.

## Add another assistant

From another plugin: contribute him to `Cast`. Here: copy `alfred.ts` and add him to `OWN` in `cast.ts`.

## How it works

Each assistant is a normal Pi session at the top level, Private to you. Pi handles saving, restarts, summaries, tools, model and rights.
The plugin stores only his memory. His model is the default for new sessions at first; change it in Model and permissions.

| File | Job |
| --- | --- |
| `character.ts`, `alfred.ts`, `cast.ts`, `contract.server.ts` | Define each assistant; the `Cast` registry and `HandOff` |
| `server.ts`, `store.ts` | Make his session, memory and rights once per owner. The worker asks here whose session it is (`Whose`) |
| `worker.ts`, `persona.ts` | His instructions, a screen chip's words for him, calls that wait for a yes, and how each session's run ended |
| `abilities.ts`, `permissions.tsx` | Sort calls by permission, and the sheet to set them |
| `caring.ts`, `caring-tools.ts` | The sessions he looks after. He catches up on what ended while Pi was off |
| `recall.ts` | Searching and reading your other sessions, as you |
| `assistants.tsx`, `place.ts`, `to-write.ts`, `looking.ts`, `shown.ts` | The face in the bar, the popup, and the chip and quote he is called with |
| `ask.ts`, `quote.tsx` | Asking him about words on the page |
| `figure.tsx`, `face.tsx`, `props.ts`, `bubble.tsx`, `mine.ts` | His drawings and speech |
| `its-acts.tsx` | His menu |
| `own-face.ts`, `own-acts.ts`, `speaks-to.ts`, `archive-holds.ts` | Copies of contracts from Studio, Notify and Replies |

Without Studio he still has his face and popup, but Pi's full menu. Without Notify, reminders stay on the page. Only the owner of a
Pi has assistants.

`ALFRED_SHOTS=<folder>` keeps the browser test's screenshots.
