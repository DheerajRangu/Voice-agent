"""Optional local Telugu recognition. The worker has no cloud configuration."""

import asyncio
import json
import os
from pathlib import Path

from .telugu_tts import PYTHON

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND / ".models" / "hima-asr"


def available():
    return (
        os.getenv("RREX_TELUGU_ASR") == "hima"
        and PYTHON.is_file()
        and all(
            (ROOT / path).is_file()
            for path in (
                "hima_onnx.py",
                "tokenizer.json",
                "keep_ids.json",
                "embed.npy",
                "start_of_text.npy",
                "mel_filters.npy",
                "onnx/encoder_model_int8.onnx",
                "onnx/encoder_model_int8.onnx_data",
                "onnx/decoder_model_int8.onnx",
                "onnx/decoder_model_int8.onnx_data",
            )
        )
    )


class Recognizer:
    def __init__(self):
        self.proc = None
        self.lock = asyncio.Lock()

    async def close(self):
        p, self.proc = self.proc, None
        if p:
            if p.returncode is None:
                try:
                    p.kill()
                except ProcessLookupError:
                    pass
            await p.communicate()

    async def transcribe(self, pcm):
        if self.lock.locked():
            raise BlockingIOError
        async with self.lock:
            try:
                async with asyncio.timeout(10):
                    if self.proc is None or self.proc.returncode is not None:
                        self.proc = await asyncio.create_subprocess_exec(
                            str(PYTHON),
                            "-I",
                            "-u",
                            str(BACKEND / "native/recognize_telugu.py"),
                            cwd=ROOT,
                            env={
                                "PATH": "/usr/bin:/bin",
                                "TOKENIZERS_PARALLELISM": "false",
                            },
                            stdin=asyncio.subprocess.PIPE,
                            stdout=asyncio.subprocess.PIPE,
                            stderr=asyncio.subprocess.DEVNULL,
                        )
                    p = self.proc
                    p.stdin.write(len(pcm).to_bytes(4, "little") + pcm)
                    await p.stdin.drain()
                    value = json.loads(await p.stdout.readline())
                    if not isinstance(value, str) or len(value) > 600:
                        raise ValueError("Invalid transcript")
                    return value
            except BaseException:
                await self.close()
                raise
