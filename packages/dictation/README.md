# Dictation

A microphone beside Send. **Press it** to dictate a message. **Hold it** to talk with the agent in [voice mode](#voice-mode).

**Voice mode is built on [pi-roam-voice](https://github.com/badlogic/pi-roam-voice) by [Mario Zechner](https://mariozechner.at)**,
under the MIT licence. The speech server, talking over an answer and reading aloud are his work. Our changes are under
[How it works](#how-it-works), the licences in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). Thank you, Mario.

## Dictate

Press the microphone and speak. Then:

- **Send** (or Enter on a desktop) sends what you said, together with anything you typed.
- **Stop** puts the words in the message box so you can check them first.
- **The cross** throws the recording away. Undo shows for a few seconds.

It also works in other long text fields, such as comments. There, Stop puts the words in and nothing is sent.

What to expect:

- **Private and free.** Speech is turned into text on the machine Pi runs on, with
  [Cohere Transcribe 2](https://cohere.com/blog/transcribe-2) and [llama.cpp](https://github.com/ggml-org/llama.cpp).
- **14 languages:** English, Vietnamese, French, German, Italian, Spanish, Portuguese, Greek, Dutch, Polish, Chinese,
  Japanese, Korean and Arabic. It detects the language, and you can switch while speaking. "Um" and the like are left out.
- **You can leave after Send.** "Writing down…" shows in the chat until the message is there, with an Undo. The server
  finishes the job even if you close the page or Pi restarts. If the connection is down, it asks you to keep the page open.
- **Except when starting a session.** There the page has to send it, so stay for a second or two ("Sending, stay here…").
- **Nothing is lost.** Sound goes to Pi every three seconds and is retried until it arrives. If something goes wrong, the
  message box shows "Recorded 2:10" with the reason; press Add to write it down. Sound is deleted once its words are in the
  message, or after two days.
- **It warns you** when the microphone is muted, blocked or in use, or when something isn't installed.

## Voice mode

Hold the microphone for half a second in a chat. It turns into five bars that stay in place, each as tall as how loud it is
now, a little differently; a dot each while it's quiet. A rising chime says it is on, a falling one that it is off, also when it ends by itself.

- **Talk.** After a 1.5 second pause, your words are sent and the answer is read aloud. You can mix English and Vietnamese.
- **Interrupt** by talking over the answer. This also stops the agent. Saying "stop" does the same and sends nothing.
- **Type** and send as usual while it is on.
- **Press the waveform** to end it. While an answer is being read, the first press only stops the reading.
- **Some sound is ignored:** noise, "um", a lone "okay" or "yeah" (unless the agent just asked something), and voices much
  quieter than yours, such as a TV. This goes by loudness, so you may need to come closer. Ignored speech isn't kept.
  Dictate anything you can't lose.
- **It goes on wherever you go:** other sessions, other apps, Alfred's popup closed. It stays with the chat you began it in,
  and a pill at the top of the page says with whom: press it to go back, or its cross to end it. While it is on, holding the
  microphone in another chat says so instead of starting. Starting a dictation ends it.
- **The first time**, you accept the voices' licence, once for this Pi. Then it downloads 1.1 GB of models, or reuses the ones
  from Mario's plugin.
- **Preferences > Voice mode** has the voice, speed and pause length.

## On a phone

| | |
| --- | --- |
| iPhone (Safari) | Dictation goes on in the background. Voice mode doesn't: locked or in another app, iOS pauses the page, so it hears and reads nothing until you come back, then goes on by itself |
| Android (Chrome) | Recording should go on, with a notification |
| Both | The screen stays on while you speak. Needs an https address or localhost |

None of this has been tried on a real phone yet. Moving to another session turns the microphone off. Your recording waits
where you made it.

## Set up

For dictation, the machine Pi runs on needs ffmpeg, llama.cpp 1.2 or newer, and the model (2.3 GB):

```sh
brew install ffmpeg llama.cpp
mkdir -p ~/.cache/cohere-transcribe && cd ~/.cache/cohere-transcribe
curl -LO https://huggingface.co/ggml-org/cohere-transcribe-2.0-GGUF/resolve/main/cohere-transcribe-2.0-Q8_0.gguf
curl -LO https://huggingface.co/ggml-org/cohere-transcribe-2.0-GGUF/resolve/main/mmproj-cohere-transcribe-2.0-Q8_0.gguf
```

If memory is short, use the small model (0.5 GB): replace `2.0` with `2.0-nano` in the address and both file names. If both
are there, the large one is used. `DICTATION_MODELS` sets another model folder, `DICTATION_FOLDER` sets where recordings go.

For voice mode, also build the speech server once. It needs Rust and takes a minute or two:

```sh
brew install rustup && rustup default stable
packages/dictation/speech/build.sh
```

This makes `bin/pi-speech` (5 MB, not in Git). Run it again after changing `speech/`.

The model takes about 4 seconds to load when you press the microphone, and unloads after ten idle minutes. The llama.cpp
server stays running, using about 60 MB. It listens on a local socket file, not the network.

## Why this model

Tested on a busy M1 with 16 GB and 98 recordings: people reading (FLEURS), Vietnamese doctors who mix in foreign words
(ViMedCSS), and macOS voices. Wrong words per hundred:

| | Transcribe 2 | Transcribe 2 nano | Whisper large-v3-turbo (before) |
| --- | --- | --- | --- |
| English | 3.3 | 5.6 | 6.7 |
| English, very quiet | 7.7 | 18.6 | 75.0 |
| English, noisy | 3.8 | 5.1 | 5.8 |
| Vietnamese | 1.7 | 4.3 | 8.2 |
| Vietnamese, very quiet | 0.9 | 3.6 | 48.0 |
| Vietnamese, noisy | 0.9 | 3.6 | 6.7 |
| Vietnamese with foreign words | 8.8 | 11.1 | 21.7 |
| Time for a sentence | 0.7 to 2 s, 2.5 s on a very busy Mac | 0.3 to 0.7 s | 5 to 15 s |
| Memory in use | 2.2 GB | 0.5 GB | not measured |

Whisper was started for each recording; the others stay loaded. The large model wrote nothing for silence or noise, so there is
no separate voice detector.

**Switching languages** can make the model skip a sentence. So when a recording has too few letters for its length, we run it
again in overlapping 2.4 second pieces to find what is missing. Then we cut the recording at a quiet spot there and write down
each side. On a different set of recordings, wrong words per hundred:

| | Halves (before) | Overlapping pieces |
| --- | --- | --- |
| English: normal, quiet, noisy | 2.7, 3.2, 2.9 in 1.2 s | the same, in 1.0 s |
| Vietnamese: normal, quiet, noisy | 3.6, 3.8, 3.5 in 1.4 s | the same, in 1.5 s |
| Vietnamese with foreign words | 13.4 in 1.0 s | the same, in 0.9 s |
| Two or three sentences in both languages, real people | 8.0 in 3.4 s | 4.6 in 4.3 s |
| Short ones, macOS voices, with a pause | 3.8 in 1.9 s | 0.0 in 2.5 s |
| Short ones, macOS voices, no pause | 19.5 in 1.4 s | 10.8 in 2.5 s |

A sentence can still be lost when the rest is spoken very fast.

## How it works

| File | Job |
| --- | --- |
| `recorder.ts` | The microphone, and sending sound in pieces |
| `route.ts` | Plain HTTP between page and server, because a locked phone drops its live connection |
| `recordings.ts` | Stores the pieces and decides when to write them down |
| `hearing.ts`, `sound.ts` | Run ffmpeg and the model, spot missing words, choose where to cut |
| `model.ts` | Starts, finds and restarts the llama.cpp server |
| `outbox.ts` | Queues messages to send, or returns them with a reason |
| `dictate.tsx` | The button |
| `bar.tsx`, `wave.tsx` | The recording row |
| `areas.tsx` | The microphone in other text fields |
| `begin.ts` | For other plugins |
| `field.ts` | Takes text out of the message box and puts it back |
| `sending.ts`, `sent.tsx` | What is still being sent, and its lines in the chat |

The server sends with Pi's own `AgentConversation.submit`, as the person who recorded. So rights, model, `@` names and chat
mode work as usual, and an id stops double sends. Two dictations in a row keep their order. A message you type meanwhile goes
first. The page itself has to send when a session is being started, a file is still uploading, the text is `/compact`, or the
subagent is archived.

Voice mode is [badlogic/pi-roam-voice](https://github.com/badlogic/pi-roam-voice) at 73ac44f (MIT), cut down for one person. We
removed other machines, guests, German and the agents' server tools. In `voice/`:

| File | Job |
| --- | --- |
| `hold.ts`, `wave-button.tsx`, `line.tsx`, `setup.tsx`, `settings.tsx` | What you see and press |
| `chime.ts` | The tones for on and off; the microphone ignores them |
| `use-voice.ts`, `engine.ts` | Run voice mode in a chat |
| `talking.ts`, `keeper.tsx` | The page's one voice conversation, run whatever is shown, and its pill |
| `interruption.ts`, `near.ts`, `barge-in.ts` | Decide what counts as your speech, and when it interrupts |
| `playback.ts`, `speech-text.ts`, `answers.ts`, `transcripts.ts`, `protocol.ts`, `policy.ts` | Parts of the engine |
| `one-microphone.ts` | One microphone at a time per page |
| `server.ts`, `process.ts`, `bridge.ts` | Run the speech server and connect the page to it |
| `writer.ts` | Uses dictation's model for the text, so it is in memory once |
| `mode.ts` | Asks the agent for short answers that suit listening |
| `../speech/` | The Rust speech server: speech detection, quick interim text (Parakeet), voices (Supertonic) |

- Speech starts when the detector is 70% sure for a quarter second (Mario's: 50% for 0.15 s), and the browser removes noise
  first. In tests, typing, a fan, wind and humming didn't trigger it, and short words were still heard.
- The page logs events to Pi's log as `[tung.dictation voice …]`: when speech began, text length, why it was dropped. It never
  logs your words.

## For other plugins

`BeginDictation` (`begin.ts`) is a page component. It lets your button start a dictation in a chat's message box, with a quote.
Call `begin(quote)` directly in the press handler:

```tsx
<BeginDictation conversation={conversation} session={session}>
	{(begin) => <Button onClick={() => begin("> What it is about\n\n")}>Reply</Button>}
</BeginDictation>
```

The quote goes after any existing text, and your words go under it. Discard removes the quote too, unless it was edited; Undo
brings it back. If a recording is already running, it continues and gets the quote. Nothing is drawn if the plugin is off,
there is no message box, or the browser has no microphone. Copy the declaration to use it.

## Limits

- No live text while you speak.
- No custom vocabulary. File and tool names come out as they sound ("work tree", "package JSON").
- You can't start a session with the page closed.
- A short sentence in another language next to a long one may be lost. Vietnamese sometimes lacks punctuation.
- Voice mode can't tell your voice from another one just as close.

## Develop

Run `npm run format`, `npm run check` and `npm test` here.

- The browser test speaks into Chromium's fake microphone. It needs macOS `say` and the set-up above, or it is skipped.
- `test/states.test.ts` fakes both. `test/sent.test.ts` and `test/server.test.ts` fake only the model (`test/ears.ts`).
- `test/voice.test.ts` uses the real speech server, with the voice mode models this Mac's Pi has downloaded, or those in the
  folder `DICTATION_VOICE_MODELS`.
- `DICTATION_SHOTS=<folder>` keeps pictures. `DICTATION_BESIDE=studio,replies` runs other plugins alongside.
