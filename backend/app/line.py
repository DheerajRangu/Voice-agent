"""Deterministic offline telephone impairments for 16 kHz mono PCM16."""

import audioop
from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class Line:
    codec: str = "pcm16"
    delay_ms: int = 0
    loss: float = 0
    noise: float = 0
    disconnect_ms: int | None = None

    def packets(self, pcm, seed=17):
        rng = np.random.default_rng(seed)
        if (
            self.codec not in ("pcm16", "mulaw", "alaw")
            or not 0 <= self.loss <= 1
            or self.delay_ms < 0
        ):
            raise ValueError("Invalid line")
        state = None
        for i in range(0, len(pcm), 640):
            at = i // 32
            if self.disconnect_ms is not None and at >= self.disconnect_ms:
                raise ConnectionError("Simulated line drop")
            samples = np.frombuffer(
                pcm[i : i + 640].ljust(640, b"\0"), dtype="<i2"
            ).astype(float)
            block = (
                np.clip(
                    samples + rng.normal(0, self.noise, len(samples)), -32768, 32767
                )
                .astype("<i2")
                .tobytes()
            )
            if self.codec != "pcm16":
                narrow, state = audioop.ratecv(block, 2, 1, 16000, 8000, state, 1, 2)
                encode, decode = (
                    (audioop.lin2ulaw, audioop.ulaw2lin)
                    if self.codec == "mulaw"
                    else (audioop.lin2alaw, audioop.alaw2lin)
                )
                block = np.repeat(
                    np.frombuffer(decode(encode(narrow, 2), 2), dtype="<i2"), 2
                ).tobytes()
            yield at + self.delay_ms, bytes(640) if rng.random() < self.loss else block

    def render(self, pcm):
        return b"".join(block for _, block in self.packets(pcm))[: len(pcm)]


PROFILES = {
    "clean": Line(),
    "phone": Line("mulaw", 80),
    "poor": Line("alaw", 180, 0.06, 480),
}


def interrupt_playback(line, reply, caller, start_ms):
    """Local full-duplex fixture. Keep caller audio separate from return media."""
    if start_ms < 0 or start_ms % 20:
        raise ValueError("Use a nonnegative 20 ms boundary")
    consecutive = 0
    for stamp, block in line.packets(caller):
        level = (
            np.sqrt(np.mean(np.frombuffer(block, dtype="<i2").astype(float) ** 2))
            / 32768
        )
        consecutive = consecutive + 1 if level * 8 > 0.23 else 0
        if consecutive == 3:
            detect = start_ms + stamp + 20
            cutoff = detect + line.delay_ms
            return cutoff, reply[: cutoff * 32]
    return None, reply
