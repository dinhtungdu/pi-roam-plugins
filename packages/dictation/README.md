# Dictation

A microphone beside Send, for all speaking with Pi. **Press it** to dictate a message. **Hold it** to talk with the agent: that is
[voice mode](#voice-mode).

**Voice mode is built on [pi-roam-voice](https://github.com/badlogic/pi-roam-voice) by [Mario Zechner](https://mariozechner.at)**, under the
MIT licence. The speech server, talking over an answer and reading it aloud are his work; what was changed is under
[How it works](#how-it-works), the licences are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Thank you, Mario.

Dictation is in every message box, writes down what you say and sends it if asked. Press the microphone and speak; the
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

## Voice mode

Hold the microphone for half a second, in a chat. It becomes a waveform, which moves a little with what it hears and says.

- **Talk.** At each pause of 1.5 seconds what you said is sent as your message, and the answer is read aloud as it comes. English and
  Vietnamese may be mixed: you are written down by the same model as a dictation, and each sentence is read in its own language.
- **Write meanwhile**, and send: the message box stays as it is.
- **Talk over an answer** to stop it, and the agent's run with it. "Stop" stops both and sends nothing.
- **Press the waveform** to end it; while an answer is read, the first press ends only the reading.
- **What isn't meant for the agent isn't sent:** noise, "um" and "mm"; "okay" and "yeah" alone, but where the agent just asked
  something; and a voice much quieter than yours has been, as a television's. That one is a guess by loudness: from the far end of the
  room you may have to come closer. What is dropped is gone, as nothing said in voice mode is kept: for what must not be lost, dictate.
- Another chat turns it off, and it goes on when you are back. A dictation begun anywhere ends it: one microphone at a time.
- **Its first time** it says what the voices' licence asks. Only a person's press accepts that, once for this Pi; then its models are
  downloaded, 1.1 GB. Those Mario Zechner's voice mode has downloaded already are taken from there.
- **Preferences > Voice mode** has the voice, its speed and the pause.

## On a phone

| | |
| --- | --- |
| iPhone (Safari) | Safari should keep a page's microphone on in the back, with its orange mark; not tried on a real one yet. A call or Siri takes it away: Pi says so, and goes on in the same recording once it is free and you look at the page. |
| Android (Chrome) | Chrome should keep recording, with a notification; not tried on a real one yet. |
| Both | The screen doesn't go dark by itself while you speak. The microphone needs an https address (or localhost). |

Going to another session in Pi turns the microphone off, so none is ever on unseen; what you said waits where you said it.

## Set up

For voice mode its speech server is built once, from `speech/`, with Rust (`brew install rustup && rustup default stable`):
`packages/dictation/speech/build.sh`. It takes a minute or two and puts `bin/pi-speech` there, 5 MB, which Git leaves out; run it again after a
change in `speech/`. Without it dictation works, and voice mode says what is missing.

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

Voice mode is Mario Zechner's, [badlogic/pi-roam-voice](https://github.com/badlogic/pi-roam-voice) at 73ac44f (MIT), made for one
person: without other machines, guests, German and the agents' tools for its server. In `voice/`:

| File | |
| --- | --- |
| `hold.ts`, `wave-button.tsx`, `line.tsx`, `setup.tsx`, `settings.tsx` | What a person sees and presses |
| `use-voice.ts`, `engine.ts` | Voice mode in a conversation: microphone, room, messages, reading aloud |
| `interruption.ts`, `near.ts`, `barge-in.ts` | What counts as words, whose, and when they stop the agent |
| `playback.ts`, `speech-text.ts`, `answers.ts`, `transcripts.ts`, `protocol.ts`, `policy.ts` | The engine's parts |
| `one-microphone.ts` | One microphone at a time in a page |
| `server.ts`, `process.ts`, `bridge.ts` | The speech server's process, and the page's way to it through Pi, as its person |
| `writer.ts` | Where the speech server has what was said written down: by dictation's own ears, so Cohere is in memory once |
| `mode.ts` | What the agent is asked for meanwhile: short answers, to be heard |
| `../speech/` | The speech server, in Rust: where speech begins and ends, quick interim words (Parakeet), the voices (Supertonic) |

- **Speech** is what its detector is 70% sure of for a quarter of a second, not 50% for 0.15, and the browser takes noise out first. On
  made-up sounds typing, a fan, wind and humming began nothing with either; "yes", "no", "stop" and "không" were heard with both, also 22 dB
  quieter and over noise. A sentence with breaths of a second stayed one, which 0.8 seconds of pause cut in two.
- **The page writes what happened to Pi's log**, `[tung.dictation voice …]`: when speech began, how long a text was and why one was dropped,
  never what it said.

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

Tell your voice from another as near as you, or keep what was said in voice mode, which wasn't tried on a real iPhone yet. Show words while you speak, begin a session with the page closed, or keep a person's own vocabulary: names of files and tools come out as they
sound ("work tree", "package JSON"). A few words or a short sentence in another language beside a long one may still be left out, and
Vietnamese sometimes comes without commas and full stops.

## Develop

`npm run format`, `npm run check` and `npm test` here. The browser test speaks into Chromium's pretended microphone and needs
macOS' `say` and the set-up above; without them it is skipped. `test/states.test.ts` pretends both, `test/sent.test.ts` and
`test/server.test.ts` only the ears (`test/ears.ts`), behind Pi's real server. `DICTATION_SHOTS=<folder>` keeps pictures,
`DICTATION_BESIDE=studio,replies` runs it with other plugins on. `test/voice.test.ts` talks with the real speech server, built before, and
the models this Mac's Pi has downloaded for voice mode, or those in the folder `DICTATION_VOICE_MODELS`.

Licences of what voice mode brings along: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
