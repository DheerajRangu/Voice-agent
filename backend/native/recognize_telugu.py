"""Isolated CPU recognizer. Read length-prefixed local PCM, write one JSON line."""

import json
import os
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio_vad import SpeechDetector

detector = SpeechDetector()
sys.path.insert(0, os.getcwd())
from hima_onnx import HimaONNX

model = HimaONNX(".", precision="int8", threads=3)
source = sys.stdin.buffer
while header := source.read(4):
    length = int.from_bytes(header, "little")
    if not 8000 <= length <= 416000 or length % 640:
        raise ValueError("Invalid PCM length")
    data = source.read(length)
    if len(data) != length:
        break
    samples = np.frombuffer(data, "<i2").astype(np.float32) / 32768
    text = ""
    if detector.accepts(samples):
        text = model.transcribe(
            samples, language="te", sampling_rate=16000, max_pieces=180
        )
    print(json.dumps(text.strip()[:600]), flush=True)
