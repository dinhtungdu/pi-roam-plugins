# pi-speech

The speech server for voice mode, as one executable. It needs no Python, libraries or GPU. It is Mario Zechner's, from
[pi-roam-voice](https://github.com/badlogic/pi-roam-voice) at `73ac44f`. Our only change is who writes down whole utterances.
Dictation (the folder above) builds it with `build.sh` and runs it.

- **Speech to text:** Silero VAD 6.3 and Parakeet TDT 0.6B v3 (25 European languages)
- **Text to speech:** Supertonic 3 (10 voices, 31 languages)
- **Models:** about 1.1 GB, downloaded once and checked by SHA-256. A broken download resumes

```sh
pi-speech download --data ~/.cache/pi-speech
pi-speech check --data ~/.cache/pi-speech                 # says two sentences and hears them back
pi-speech say --data ~/.cache/pi-speech --out hello.wav "Hello there."
VOICE_TOKEN=secret PORT=8000 pi-speech serve --data ~/.cache/pi-speech
```

It listens on 127.0.0.1 unless `HOST` is set. `PORT=0` picks a free port, and the first line of output names it:
`{"listening": 43127}`. With `--with-parent` it exits when its standard input closes, so it never outlives its parent.

## Who writes the text

If `VOICE_WRITER` and `VOICE_WRITER_TOKEN` are set, each whole utterance is posted there as 16 kHz PCM16LE, and the reply is
its text (`crates/server/src/plugin.rs`). The plugin uses this for Cohere Transcribe 2, which knows Vietnamese. If that fails or
isn't set, Parakeet does it. Interim text is always Parakeet's.

## Speed

- **Text is ready when the pause ends.** Decoding starts in the first 0.2 s of silence. The result is used only if the final
  utterance has exactly the same samples.
- **No slow start from swap.** After 10 idle minutes (`VOICE_IDLE_S`) the models are freed. A new connection reloads them, and
  a tiny run every two minutes keeps them in memory while someone is connected.
- **Own kernels** (`crates/engine`) for AVX2, AVX-VNNI, AVX-512, NEON and ARM dot product, chosen at start. They use all free
  cores.
- **8-bit voices** where the processor supports it well (AVX-VNNI, AVX-512 VNNI, ARM dot product): about twice as fast and
  230 MB smaller, with the same words and timing. Force it with `PI_SPEECH_VOICE_PRECISION=full` or `8bit`.

Medians on an Intel i9-13900 (8 fast and 16 slow cores), for sentences of 1.9, 6.9 and 17.5 s, through this API:

| | |
| --- | --- |
| First audio | 38 / 73 / 151 ms |
| Whole sentence | 42 / 88 / 194 ms |
| Text, after the pause that ends an utterance | 0 ms |
| Both models from a cold disk | 1.1 s |
| Memory | 1.0 GB |

## Accuracy

Wrong words on [FLEURS](https://huggingface.co/datasets/google/fleurs) recordings not used during development (17,531 words),
next to NVIDIA's 16-bit model in transcribe.cpp:

| | pi-speech | NVIDIA's model |
| --- | --- | --- |
| English, German | 5.8 %, 4.7 % | 5.4 %, 4.8 % |
| French, Spanish, Italian, Polish | 4.5 %, 3.5 %, 1.8 %, 8.7 % | 4.4 %, 3.6 %, 1.9 %, 9.3 % |
| Noise 10 dB below the voice: English, German | 9.5 %, 14.4 % | 9.9 %, 14.6 % |
| 30 dB quieter: English, German | 14.1 %, 5.8 % | 13.8 %, 5.7 % |

With the speech detector, in household noise (voice at -25 to -60 dB of full scale, 5 to 30 dB above the noise), 8.8 % of 17,748
words were wrong, against 8.5 % without it. In four meetings recorded from the table, it passed on 96 % of the words. Music, dishes
or a dog trigger it a few times an hour, constant coughing about 70 times. Singing, TV and nearby talk count as speech.

## API

Every request needs `Authorization: Bearer $VOICE_TOKEN`, except `GET /health`.

| | |
| --- | --- |
| `GET /health` | `{"ok": true, "server": "pi-speech", "version", "api"}`. `api` goes up when older clients stop working |
| `GET /voices` | The engine, its voices (`supertonic-F1`, the default, to `supertonic-M5`) and languages |
| `POST /speak` | `{"text", "voice"?, "engine"?, "speed"?, "language"?}` to `audio/wav`, 44.1 kHz mono. `speed` 0.5 to 2 (default 1.05), at most 2000 characters |
| `WS /speak/stream` | The same requests in order, streamed. Can be cancelled |
| `WS /listen[?silence=]` | 16 kHz mono PCM16 in; `speech_start`, `speech_end`, `final` out |
| `WS /room[?silence=]` | A voice room with one owner, whose speech everyone hears. Microphones are relayed, interim text |
| `GET /models` | `{"state": "missing" \| "downloading" \| "ready" \| "failed", "done", "total", "error"}`, in bytes |
| `POST /models/download` | Starts the download (`202`, then as `GET /models`) |

Without models, `/listen` and `/room` answer 503 `{"code": "not_ready"}`, and `/speak` fails with a message.

**`/speak/stream`**

- Client: `{"type": "speak", "id", "text", …}`, `{"type": "cancel", "id"?}` (no id cancels all).
- Server: `ready`. Per request: `start {id, engine, voice, language, sampleRate}`, binary chunks (1 byte for the id's length,
  the id, PCM16LE), then `done {id, cancelled, firstChunkMs, ms, audioMs}` or `error {id?, error}`.
- Ids: `[A-Za-z0-9_-]{1,64}`.

**`/listen`**

- Client: binary microphone frames, `{"type": "reset"}`, `{"type": "vad", "silence"}`. `silence` is the pause that ends an
  utterance, 0.3 to 2 s, from the next one on.
- Server: `ready {sampleRate, silence}`, `speech_start`, `speech_end`, `final {text, ms}`, `vad {silence}`, `error`.
- An utterance includes 750 ms before the detected speech. It also ends when no audio arrives for the pause plus 0.3 s.

**`/room`**

The caller names the participant in headers, trusted because of the token: `X-Room` (`p2-[A-Za-z0-9_-]{3,160}`),
`X-Participant-Id`, `X-Participant-Name` (percent-encoded), `X-Participant-Role` (`owner` or `guest`).

- Client: microphone frames (at most 16000 bytes, in real time and up to 2 s ahead), `reset` and `vad` as above. The owner
  also sends `config {voice?, engine?, speed?, language?}`, `speak {id, text}` (each id is said once), `cancel {id?}`.
- Server, to all: `welcome {room, you, members, tts, current, micSampleRate, limits}`, `member_joined`, `member_updated`,
  `member_left`, `config`, `speak_ack {id, duplicate}`, `tts_start`, `tts_done {id, cancelled}`, `tts_error`,
  `talking {participant, on}`.
- Server, to the speaker: `speech_start`, `interim {text, ms}` (every 0.4 s for the first 6 s), `speech_end`, `final`.
- Server, when something is wrong: `error {code, message, id?}`.
- Binary: `kind u8, n u8, id, a zero when 2 + n is odd, PCM16LE`. Kind 1 is the agent's speech, and `id` the utterance. Kind 2
  is a person's microphone at 16 kHz, and `id` the participant. It is never sent back to them.
- Close codes: 1008 microphone faster than real time for 10 s; 1009 frame over 64 KB; 1013 client too slow (4 MB waiting, or
  nothing taken for 10 s) or room full.

**Environment:** `VOICE_VAD_THRESHOLD` (0.5), `VOICE_VAD_SILENCE` (0.8), `VOICE_VAD_MIN_SPEECH` (0.15), `VOICE_VAD_PREROLL_MS`
(750), `VOICE_INTERIM_MS` (400; 0 for none), `VOICE_INTERIM_MAX_S` (6), `VOICE_ROOM_MAX_ROOMS`, `_CONNECTIONS`,
`_TOTAL_CONNECTIONS`, `_PUBLISHERS`, `_PENDING`, `_BACKLOG_BYTES`, `VOICE_ROOM_HUMAN_QUEUE_S`, `VOICE_ROOM_SEND_TIMEOUT_S`.

## Code

- `crates/engine` runs the models: Supertonic from ONNX (`onnx.rs`), Parakeet from GGUF (`gguf.rs`). The server only uses its
  `src/lib.rs`: say a sentence, transcribe samples.
- `crates/server` is the rest. `segmenter.rs` cuts utterances, `vad.rs` detects speech, `speech.rs` loads, unloads and decodes
  ahead, `rooms.rs`, `listen.rs`, `stream.rs` and `api.rs` serve, `socket.rs` is one client's queue, `models.rs` downloads.

```sh
cargo test --release                                                                # no models needed
PI_SPEECH_MODELS=~/.cache/pi-speech cargo test --release -- --include-ignored        # with the models
VOICE_TOKEN=secret node tests/client.mjs http://127.0.0.1:8000                      # the whole API, against any server
```

`crates/server/tests/fixtures/*.py` made the fixtures: sentence splits from Supertone's helper, detector probabilities from ONNX
Runtime, and utterances by sherpa-onnx's rules. Our utterances must match those to the sample.

## Building

`cargo build --release` needs Rust and a C compiler (for `ring`, used for TLS). Output goes to the repository's
`node_modules/.cache/pi-speech`, which Pi doesn't watch.

After changing dependencies, run `node scripts/notices.mjs` to update `../licenses/rust-crates.txt`.

## Licences

See [../THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md). If you change a model's source in `crates/engine/src/models.rs`,
update that file too.
