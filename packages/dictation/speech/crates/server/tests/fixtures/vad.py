"""Writes the detector's weights and what onnxruntime makes of the computed sound (src/voicelike.rs), from silero-vad 6.3
(https://github.com/snakers4/silero-vad/tree/v6.3/src/silero_vad/data: silero_vad_16k.safetensors and silero_vad.onnx in
<data>). Needs numpy and onnxruntime:
VOICELIKE=<data>/voicelike.pcm cargo test --release -p pi-speech voicelike -- --ignored
python crates/server/tests/fixtures/vad.py <data>
voicelike.json also holds what sherpa-onnx's rules made of the sound with Silero 4: the probabilities it followed and its
utterances ("followed", "cases"). They stay as they are: they prove the rules.
"""
import json, struct, sys
from pathlib import Path
import numpy as np, onnxruntime as ort

data, server = Path(sys.argv[1]), Path(__file__).parents[2]
raw = (data / "silero_vad_16k.safetensors").read_bytes()
start = 8 + struct.unpack("<Q", raw[:8])[0]
tensors = json.loads(raw[8:start])
order = ["stft_conv.weight", *(f"conv{n}.{part}" for n in (1, 2, 3, 4) for part in ("weight", "bias")),
         "lstm_cell.weight_ih", "lstm_cell.weight_hh", "lstm_cell.bias_ih", "lstm_cell.bias_hh", "final_conv.weight", "final_conv.bias"]
with open(server / "assets/silero.bin", "wb") as out:
    for name in order:
        first, last = tensors[name]["data_offsets"]
        out.write(raw[start + first:start + last])

x = np.fromfile(data / "voicelike.pcm", "<i2").astype(np.float32) / 32768
session = ort.InferenceSession(data / "silero_vad.onnx")
state, context, probabilities = np.zeros((2, 1, 128), np.float32), np.zeros(64, np.float32), []
for at in range(0, len(x) - 511, 512):
    window = x[at:at + 512]
    p, state = session.run(None, {"input": np.concatenate([context, window])[None], "state": state, "sr": np.array(16000)})
    context = window[-64:]
    probabilities.append(float(p[0, 0]))
fixture = server / "tests/fixtures/voicelike.json"
fixture.write_text(json.dumps({**json.loads(fixture.read_text()), "probabilities": probabilities}))
