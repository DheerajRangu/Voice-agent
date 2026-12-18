"""Private, framed AVFoundation worker. One in-flight utterance per process."""

import asyncio, struct, json, os, sys
from pathlib import Path
from contextlib import aclosing
from collections import OrderedDict
from weakref import WeakKeyDictionary
import numpy as np
from . import media

BINARY = Path(__file__).resolve().parents[1] / "native" / "voice-worker"
_workers = WeakKeyDictionary()
_cache = OrderedDict()


def available():
    return (
        sys.platform == "darwin"
        and BINARY.is_file()
        and os.getenv("RREX_NATIVE", "1") == "1"
    )


class Worker:
    def __init__(self):
        self.lock = asyncio.Lock()
        self.proc = None
        self.ready = False

    async def close(self):
        p, self.proc = self.proc, None
        self.ready = False
        if p:
            if p.returncode is None:
                try:
                    p.kill()
                except ProcessLookupError:
                    pass
            # Drain a paused stdout pipe so wait() cannot hang after a barge-in.
            await p.communicate()

    async def chunks(self, voice, text, pace):
        async with self.lock:
            complete = False
            try:
                if not self.proc or self.proc.returncode is not None:
                    self.proc = await asyncio.create_subprocess_exec(
                        str(BINARY),
                        stdin=asyncio.subprocess.PIPE,
                        stdout=asyncio.subprocess.PIPE,
                        stderr=asyncio.subprocess.DEVNULL,
                        limit=32768,
                    )
                p = self.proc
                p.stdin.write(
                    json.dumps(dict(voice=voice, text=text, pace=pace)).encode() + b"\n"
                )
                await p.stdin.drain()
                data = bytearray()
                total = 0
                # Keep fractional sample positions across frames, including boundaries.
                previous = None
                offset = 0
                while True:
                    header = await asyncio.wait_for(p.stdout.readexactly(8), 4)
                    rate, length = struct.unpack("<II", header)
                    if not rate and not length:
                        if not total:
                            raise ValueError("Empty audio")
                        self.ready = complete = True
                        if data:
                            yield bytes(data)
                        return
                    if (
                        not 8000 <= rate <= 96000
                        or not 0 < length <= 262144
                        or length % 4
                    ):
                        raise ValueError("Invalid audio")
                    raw = await asyncio.wait_for(p.stdout.readexactly(length), 2)
                    values = np.frombuffer(raw, dtype="<f4")
                    if previous is not None:
                        values = np.concatenate(([previous], values))
                    previous = values[-1]
                    span = (len(values) - 1) * 16000
                    indices = np.arange(offset, span, rate)
                    offset += len(indices) * rate - span
                    pcm = np.interp(indices / 16000, np.arange(len(values)), values)
                    data.extend(
                        np.clip(pcm * 32767, -32768, 32767).astype("<i2").tobytes()
                    )
                    total += len(pcm)
                    if total > 720000:
                        raise ValueError("Audio too long")
                    while len(data) >= 1280:
                        yield bytes(data[:1280])
                        del data[:1280]
            finally:
                if not complete:
                    await self.close()


def worker():
    return _workers.setdefault(asyncio.get_running_loop(), Worker())


async def shutdown():
    instance = _workers.pop(asyncio.get_running_loop(), None)
    if instance:
        await instance.close()


async def warm():
    w = worker()
    if w.ready or w.lock.locked():
        return
    try:
        async for _ in w.chunks("Rishi", "Ready.", 1):
            pass
    except (OSError, ValueError, TimeoutError, EOFError):
        pass


async def audio(route, text, choice, cache=True):
    selected = route.cfg.speaker if choice == "Auto" else choice
    name = {
        "te_IN": "Geeta",
        "hi_IN": "Lekha",
        "en_IN": "Rishi" if selected == "Auto" else selected,
    }[media.locale(text)]
    if route.cfg.tts == "Local" and available() and name in ("Rishi", "Geeta", "Lekha"):
        key = (name, route.cfg.pace, text)
        fixed = cache and media.fixed(text)
        route.t.setdefault("coldVoice", not worker().ready)
        if fixed and key in _cache:
            route.t.update(cacheHit=True, speechProvider="AVFoundation")
            yield _cache[key]
            return
        sent = False
        saved = bytearray()
        pace = route.cfg.pace * (0.94 if text.endswith("?") else 1)
        try:
            async with aclosing(worker().chunks(name, text, pace)) as source:
                async for block in source:
                    sent = True
                    route.t["speechProvider"] = "AVFoundation"
                    if fixed:
                        saved.extend(block)
                    yield block
            if fixed and len(saved) <= 320000:
                _cache[key] = bytes(saved)
                while len(_cache) > 24:
                    _cache.popitem(last=False)
            return
        except (OSError, ValueError, TimeoutError, EOFError):
            route.t["synthesisError"] = True
            if sent:
                raise
    route.t["speechProvider"] = route.cfg.tts
    yield await route.render(text, choice)
