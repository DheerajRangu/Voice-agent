"""Offline speech check for one Studio utterance. No state shared between turns."""

from importlib.metadata import distribution

import numpy as np
import onnxruntime as ort


class SpeechDetector:
    def __init__(self):
        path = distribution("silero-vad").locate_file(
            "silero_vad/data/silero_vad_16k_sequence.onnx"
        )
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        options.inter_op_num_threads = 1
        self.model = ort.InferenceSession(
            str(path), sess_options=options, providers=["CPUExecutionProvider"]
        )

    def probabilities(self, samples):
        # Each 32 ms window at 16 kHz includes 64 samples of preceding context.
        padded = np.pad(samples, (64, (-len(samples)) % 512))
        windows = np.lib.stride_tricks.sliding_window_view(padded, 576)[::512]
        initial = np.zeros((1, 1, 128), dtype=np.float32)
        return self.model.run(
            ["speech_probs"],
            {"input": np.ascontiguousarray(windows), "h": initial, "c": initial},
        )[0]

    def accepts(self, samples):
        if len(samples) < 4096 or np.max(np.abs(samples)) < 0.02:
            return False
        # Require a sustained voice, while allowing a short yes or goodbye.
        run = 0
        for score in self.probabilities(samples):
            run = run + 1 if score >= 0.6 else 0
            if run >= 5:
                return True
        return False
