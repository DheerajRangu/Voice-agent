"""Exercise the real detector with the optional Hima interpreter."""

import subprocess
import sys
from pathlib import Path


def test_noise_is_not_a_telugu_turn():
    import pytest
    from app.telugu_tts import PYTHON

    if not PYTHON.exists():
        pytest.skip("Optional Hima environment absent")
    subprocess.run([str(PYTHON), "-I", __file__], check=True, timeout=30)


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "native"))
    import numpy as np
    from studio_vad import SpeechDetector

    detector = SpeechDetector()
    t = np.arange(48000) / 16000
    rng = np.random.default_rng(351)
    for clip in [
        np.zeros(len(t)),
        0.19 * np.sin(2 * np.pi * 170 * t),
        rng.normal(0, 0.08, len(t)),
        rng.normal(0, 0.02, len(t)) * (np.sin(24 * t) + 1),
    ]:
        assert not detector.accepts(clip.astype(np.float32))

    # Isolated spikes never add up to a word. Reset evidence between calls.
    clip = np.ones(16000, dtype=np.float32)
    for scores, expected in [
        ([0.9, 0.1] * 20, False),
        ([0.9] * 4, False),
        ([0.9] * 3, False),
        ([0.8] * 5, True),
    ]:
        detector.probabilities = lambda _: scores
        assert detector.accepts(clip) == expected
