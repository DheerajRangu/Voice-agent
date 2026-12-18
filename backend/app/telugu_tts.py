"""Optional local Studio speech. Never relay text to a remote fallback."""

import asyncio
import json
import os
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ROOT = Path(__file__).resolve().parents[1] / ".models" / "hima"
PYTHON = ROOT / ".venv/bin/python"
VOICES = ("Bhavana", "Sravani", "Lakshmi")


class Speech(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=500, pattern=r"\S")
    voice: Literal["Bhavana", "Sravani", "Lakshmi"]


def available():
    return os.getenv("RREX_TELUGU_TTS", "1") == "1" and all(
        (ROOT / path).is_file()
        for path in (
            ".venv/bin/python",
            "hima_onnx/__init__.py",
            "onnx/voices/frame_int8.onnx",
            "onnx/voices/step_int8.onnx",
            "onnx/decoder_int8.onnx",
            "prefix.safetensors",
            "tokenizer.model",
            "voices/voices.safetensors",
            "voices/voices.json",
            "config.yaml",
        )
    )


class Worker:
    def __init__(self):
        self.lock = asyncio.Lock()
        self.proc = None

    async def close(self):
        p, self.proc = self.proc, None
        if p:
            if p.returncode is None:
                try:
                    p.kill()
                except ProcessLookupError:
                    pass
            await p.communicate()

    async def render(self, request: Speech):
        if self.lock.locked():
            raise BlockingIOError()
        async with self.lock:
            try:
                async with asyncio.timeout(12):
                    if self.proc is None or self.proc.returncode is not None:
                        self.proc = await asyncio.create_subprocess_exec(
                            str(PYTHON),
                            "-I",
                            "-u",
                            str(
                                Path(__file__).resolve().parents[1]
                                / "native/telugu_worker.py"
                            ),
                            cwd=ROOT,
                            env={"PATH": "/usr/bin:/bin", "PYTHONIOENCODING": "utf-8"},
                            stdin=asyncio.subprocess.PIPE,
                            stdout=asyncio.subprocess.PIPE,
                            stderr=asyncio.subprocess.DEVNULL,
                        )
                    p = self.proc
                    p.stdin.write(json.dumps(request.model_dump()).encode() + b"\n")
                    await p.stdin.drain()
                    size = int.from_bytes(await p.stdout.readexactly(4), "little")
                    if not 44 < size <= 2400044:
                        raise ValueError()
                    data = await p.stdout.readexactly(size)
                    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
                        raise ValueError()
                    return data
            except BaseException:
                await self.close()
                raise
