# Dictation

A microphone beside Send, in every message box, that writes down what you say and sends it if asked. Press it and speak; the
row it stands in shows how loud and how long it hears you. **Send**, where it always is, sends what you said with what is typed
around it. **Stop**, the square beside it, writes your words into the message, after what is there, for you to look over. The cross at
the other end drops them, with Undo beside the microphone for a few seconds. On a desktop Enter is Send.

- **Send needs nothing more of you.** The field is free at once, and "Writing down…" stands at the end of the chat until the
  message does. The machine Pi runs on writes it down and sends it as you, also with the phone locked, the page closed or Pi
  started anew. Your page has to stay only until the last seconds of sound are there, mostly less than a tenth of a second;
  without a connection it says "keep this page open".
- **Undo** on that line, for as long as it stands, brings it all back. Nothing is held back for it, so a short one is gone fast.
- **What can't be sent comes back** as "Recorded 2:10", with why, and what you had typed is in the field again: nothing was
  heard, something isn't installed, you may not write there any more. An empty message is never sent.
- **In a box that starts a session** your page does it, as Pi makes the session there with the model, place and files chosen on
  that page, and names it by its first words: "Sending, stay here…", for a second or two. Leave before, and it waits there.

- **In every field for longer words**, a comment, an answer, what a coordinator is for, the microphone is at its lower end. **Stop** puts the
  words in, and nothing is sent. A field for code or a key has none.

- **It writes down on the machine Pi runs on**, with [Cohere Transcribe 2](https://cohere.com/blog/transcribe-2), an open
  model run by [llama.cpp](https://github.com/ggml-org/llama.cpp): nothing you say goes to anyone else, and it costs nothing.
  It knows English, Vietnamese, French, German, Italian, Spanish, Portuguese, Greek, Dutch, Polish, Chinese, Japanese, Korean
  and Arabic, finds out which it is, and you may change between them as you speak. "Um" and the like are left out.
- **It goes on while you are elsewhere**, on a locked phone or in another app, as far as the phone lets a web page: see below.
- **Nothing is lost.** Every three seconds go to Pi by themselves, and are sent again until they arrive. Where the page was
  thrown away as you spoke, or you went elsewhere before Stop had the words, the message box says "Recorded 2:10" when you
  are back, beside Send, and a press on Add writes it down. What couldn't be written down waits there as well. The sound
  is deleted once its words are in the message, or after two days.
- **It says so when it doesn't hear you:** a muted microphone after four seconds, one the browser blocks or something else
  has, and at the first press what isn't installed where Pi runs.
- **A long one is written down while you speak**, so at its end only the last of it is waited for.

## On a phone

| | |
| --- | --- |
| iPhone (Safari) | Safari should keep a page's microphone on in the back, with its orange mark; not tried on a real one yet. A call or Siri takes it away: Pi says so, and goes on in the same recording once it is free and you look at the page. |
| Android (Chrome) | Chrome should keep recording, with a notification; not tried on a real one yet. |
| Both | The screen doesn't go dark by itself while you speak. The microphone needs an https address (or localhost). |

Going to another session in Pi turns the microphone off, so none is ever on unseen; what you said waits where you said it.

## Set up

The machine Pi runs on needs ffmpeg, llama.cpp 1.2 or newer and the model, 2.3 GB:

```sh
brew install ffmpeg llama.cpp
mkdir -p ~/.cache/cohere-transcribe && cd ~/.cache/cohere-transcribe
curl -LO https://huggingface.co/ggml-org/cohere-transcribe-2.0-GGUF/resolve/main/cohere-transcribe-2.0-Q8_0.gguf
curl -LO https://huggingface.co/ggml-org/cohere-transcribe-2.0-GGUF/resolve/main/mmproj-cohere-transcribe-2.0-Q8_0.gguf
```

A machine with little memory takes the small model instead, 0.5 GB: the same two files with `2.0-nano` in place of `2.0`, there
and in the address. Where both are there, the large one is used. `DICTATION_MODELS` names another folder for them,
`DICTATION_FOLDER` where recordings lie meanwhile.

The model loads as you press the microphone, some 4 seconds, and stays in memory until ten minutes after it last wrote something
down. A long recording is written down as it goes, which keeps it there. llama.cpp's server stays, with some
60 MB, until the machine is started anew; it listens on a file in the temporary folder, not on the network.

## Which model, and why

Tried on an M1 with 16 GB that was busy with other work, on 98 recordings: public ones of people reading (FLEURS) and of
Vietnamese doctors who mix in foreign words (ViMedCSS), some made quiet or noisy, and macOS' voices. Words wrong of a hundred:

| | Transcribe 2 | Transcribe 2 nano | Whisper large-v3-turbo, before |
| --- | --- | --- | --- |
| English | 3.3 | 5.6 | 6.7 |
| English, very quiet | 7.7 | 18.6 | 75.0 |
| English, noisy | 3.8 | 5.1 | 5.8 |
| Vietnamese | 1.7 | 4.3 | 8.2 |
| Vietnamese, very quiet | 0.9 | 3.6 | 48.0 |
| Vietnamese, noisy | 0.9 | 3.6 | 6.7 |
| Vietnamese with foreign words | 8.8 | 11.1 | 21.7 |
| A sentence is there after | 0.7 to 2 s, 2.5 s on a very busy Mac | 0.3 to 0.7 s | 5 to 15 s |
| Memory while in use | 2.2 GB | 0.5 GB | not measured |

Whisper was started for each recording, the others stay loaded; loading takes about 5 seconds, while you speak.

- **Silence and noise** (hiss, hum, clicks, tones) gave no words from the large model, so nothing listens for a voice before it.
- **A change of language** between two sentences may make the model leave out one of them, unnoticed, though it hears each in a
  short piece. So a recording with fewer letters than its speech has time for is heard again in pieces of 2.4 seconds that
  overlap. What those say and the whole doesn't is missing: there it is cut, where it is quiet, and each side heard for itself.
  The pieces only show where to cut; no word of theirs is used, so none is said twice.

That was measured on other recordings, as the ones above weren't kept: 48 of each language and of the doctors, the same people
one after the other in 160, macOS' voices in 80. Words wrong of a hundred, and seconds for one on the same busy Mac:

| | Heard again in halves, before | In overlapping pieces |
| --- | --- | --- |
| English; quiet; noisy | 2.7; 3.2; 2.9, in 1.2 s | the same, in 1.0 s |
| Vietnamese; quiet; noisy | 3.6; 3.8; 3.5, in 1.4 s | the same, in 1.5 s |
| Vietnamese with foreign words | 13.4, in 1.0 s | the same, in 0.9 s |
| Two or three sentences in both languages, read by people | 8.0, in 3.4 s | 4.6, in 4.3 s |
| Short ones by macOS' voices, a breath between | 3.8, in 1.9 s | 0.0, in 2.5 s |
| Short ones by macOS' voices, no breath between | 19.5, in 1.4 s | 10.8, in 2.5 s |

A sentence is still lost where the rest is spoken so fast that nothing seems to be missing.

## How it works

| File | |
| --- | --- |
| `recorder.ts` | The microphone in the page, and its pieces on their way |
| `route.ts` | What page and server say to each other: plain requests, as a locked phone loses its connection to Pi |
| `recordings.ts` | The pieces on the disk, and when what is written down |
| `hearing.ts`, `sound.ts` | ffmpeg and the model, and whether words are missing; where to cut |
| `model.ts` | llama.cpp's server: started, found again, started anew where it broke |
| `outbox.ts` | What is to be sent: kept beside its sound, in order, once, or back with why |
| `dictate.tsx` | The button, and what waits in its place |
| `bar.tsx`, `wave.tsx` | The recording's row, on one line on the smallest phone but for what went wrong |
| `areas.tsx` | The same in fields that are no message box, found in the page |
| `begin.ts` | What other plugins may begin one with |
| `field.ts` | What stands in the message field, taken out and given back |
| `sending.ts`, `sent.tsx` | What the page has sent and the server hasn't got whole yet; the lines over the field |

It is sent by Pi's own Send, `AgentConversation.submit`, called on the server as the person whose recording it is. So their rights,
the model, what is named with `@`, a run at work and chat mode are as with a press on Send there; and as each has an id, Pi
takes it once, however often it is tried.

- **Two in a row keep their order**, in one conversation: the second waits for the first.
- **What you type and send meanwhile goes first.** Pi's Send waits for nobody, and the line under it shows what is still to come.
- **What only the page can send, it does**, as in a box that starts a session: with a file still uploading, `/compact`, or in
  an archived subagent.

## For other plugins

`BeginDictation` (`begin.ts`), a component for the page: a button of yours that begins a dictation in the message box of a conversation,
with a quote. It takes the `session`, the `conversation` and what draws the button, given `begin(quote)` to call in the press itself:

```tsx
<BeginDictation conversation={conversation} session={session}>
	{(begin) => <Button onClick={() => begin("> What it is about\n\n")}>Reply</Button>}
</BeginDictation>
```

The quote stands after all that is written, and what is said comes under it. Discard takes it out again, unless it was changed meanwhile,
and Undo brings it back; a recording under way goes on and has it too; what waits from before waits on. It draws nothing where nobody can
dictate: without this plugin, without a message box to write in, or without a microphone in the browser. Name it by a copy of that line.

## What it doesn't do

Show words while you speak, begin a session with the page closed, or keep a person's own vocabulary: names of files and tools come out as they
sound ("work tree", "package JSON"). A few words or a short sentence in another language beside a long one may still be left out, and
Vietnamese sometimes comes without commas and full stops.

## Develop

`npm run format`, `npm run check` and `npm test` here. The browser test speaks into Chromium's pretended microphone and needs
macOS' `say` and the set-up above; without them it is skipped. `test/states.test.ts` pretends both, `test/sent.test.ts` and
`test/server.test.ts` only the ears (`test/ears.ts`), behind Pi's real server. `DICTATION_SHOTS=<folder>` keeps pictures,
`DICTATION_BESIDE=studio,replies` runs it with other plugins on.
