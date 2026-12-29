# Changelog

## [0.1.0]

- Voice mode no longer goes deaf after talking over the agent: speech is sent again without turning it off and on, and the microphone is opened again when the phone took it away while you were gone.
- Undo beside Discarded, and beside what is being written down, is in ink, apart from the grey words.
- A microphone beside Send: speak the message, on a locked phone too where the phone allows it; written down on the machine Pi runs on.
- Easier with a thumb: more room around the microphone and between it and Send.
- Nothing you said is lost by a press: Discard has Undo, what couldn't be written down is kept, and words that are ready while you are elsewhere wait for you.
- What waits says "Recorded 2:10" with Add beside Send, so you can write and send meanwhile.
- It says when it can't hear you, when something else has the microphone, and what isn't installed before you speak, not after.
- Written down by Cohere Transcribe 2, in place of Whisper: fewer words wrong, most of all in Vietnamese and when you speak low, and there in a second or two. It needs llama.cpp and its model: see Set up in the README.
- A sentence in another language isn't left out, and quiet speech is heard without the click each recording began with.
- Send while you speak: one press, and what you said is written down and sent for you, also with the phone locked or the page closed. Stop beside it puts the words into the message, as before.
- Stop is a round button beside Send, the two a pair, each with a thumb's room. What the row says stays on one line on the smallest phone, and a long recording's time has its hours: "3:12:07".
- A sentence in another language is left out less often, also without a breath before it: where words seem to be missing, it listens again in short pieces.
- From words selected in a chat, with the plugin Selection: Reply with dictation quotes them in the message and listens at once. Discard drops the quote as well, Undo brings both back.
- After words are added to a long message, its end is in sight.
- What you say goes after what is already written, wherever the cursor was left. It could end up in front of it.
- The microphone is in every field for longer words, too: a comment, an answer, what a coordinator is for.
- A short one after a while is there up to three seconds sooner: the model loads as you press the microphone, and stays for ten minutes, not five.
- Voice mode, in the same microphone: hold it to talk with the agent. What you say is sent at each pause and the answers are read aloud, each sentence in its own language, English or Vietnamese. A thin waveform stands where the microphone was, and you can write and send meanwhile. It is Mario Zechner's, made for one person, with Cohere Transcribe 2 for what you say.
- Voice mode leaves out noise, "um", "okay" to yourself and voices further away, and waits 1.5 seconds before it sends, not 0.8.
