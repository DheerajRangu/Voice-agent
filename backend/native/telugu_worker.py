"""Run only from the isolated local model environment. One framed WAV per line."""

import io
import json
import os
import re
import sys
import wave
import numpy as np

sys.path.insert(0, os.getcwd())
from hima_onnx import OnnxTTS

model = OnnxTTS(".", precision="int8", threads=3)


def synthesize(text, preset):
    # The small model packs short sentences into one take by default. Give
    # a follow-up its own breath without breaking up names, URLs or amounts.
    parts = re.split(r"(?<=[?!।])\s+|(?<=[ఀ-౿]\.)\s+", text.strip(), maxsplit=2)
    clips = []
    for part in parts:
        audio = model.say(part, voice=preset, seed=42, retries=1)
        if not len(audio) or not np.isfinite(audio).all():
            raise ValueError("Invalid phrase")
        # Trim only sustained quiet at the edges. Preserve soft consonants.
        active = np.flatnonzero(np.abs(audio) > 0.004)
        if not len(active):
            raise ValueError("Silent phrase")
        start = max(0, active[0] - 1920)
        end = min(len(audio), active[-1] + 1920)
        if clips:
            gap = max(0, 5280 - tail - (active[0] - start))
            clips.append(np.zeros(gap, dtype=np.float32))
        clips.append(audio[start:end])
        tail = end - active[-1]
    return np.concatenate(clips)


for line in sys.stdin.buffer:
    request = json.loads(line)
    pcm = synthesize(request["text"], request["voice"])
    if (
        not 2400 <= len(pcm) <= 1200000
        or not np.isfinite(pcm).all()
        or np.max(np.abs(pcm)) < 0.01
    ):
        raise ValueError("Invalid speech")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setparams((1, 2, 24000, 0, "NONE", "NONE"))
        wav.writeframes((np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes())
    data = buf.getvalue()
    sys.stdout.buffer.write(len(data).to_bytes(4, "little") + data)
    sys.stdout.buffer.flush()
