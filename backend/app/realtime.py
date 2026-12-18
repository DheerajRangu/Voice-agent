"""Incremental microphone previews and one ordered speech worker per turn."""

import asyncio, threading
import time
import numpy as np
from . import media, native
from contextlib import aclosing


class Preview:
    def __init__(self):
        self.task = None
        self.last = 0
        self.abort = threading.Event()

    def reset(self):
        if self.task:
            self.abort.set()
            self.task.cancel()
        self.task = None
        self.last = 0

    def feed(self, pcm, language, publish):
        # Bound speculative work. Never enqueue behind another decoder.
        interval = {"English": 1.2, "Hindi": 1.8, "Telugu": 3.6}[language]
        if (
            len(pcm) - self.last < interval * 32000
            or media.lock.locked()
            or (self.task and not self.task.done())
        ):
            return
        if np.max(np.abs(np.frombuffer(pcm[-3200:], dtype="<i2").astype(float))) < 650:
            return
        self.last = len(pcm)
        self.abort = threading.Event()
        abort = self.abort
        snapshot = bytes(pcm[-192000:])

        async def decode():
            try:
                text = await asyncio.to_thread(
                    media.stt.transcribe, snapshot, language, abort.is_set
                )
                if media.usable(text):
                    await publish({"event": "partial", "text": text})
            except (OSError, ValueError, RuntimeError):
                # Final recognition remains authoritative.
                return

        self.task = asyncio.create_task(decode())


class SpeechQueue:
    def __init__(self, stream, send, valid, meter, started, timings, voice, route=None):
        self.route = route
        self.stream = stream
        self.send = send
        self.valid = valid
        self.meter = meter
        self.started = started
        self.timings = timings
        self.voice = voice
        self.queued = 0
        self.jobs = asyncio.Queue(maxsize=4)
        self.worker = asyncio.create_task(self.play())

    def push(self, text, revision):
        self.queued += 1
        self.jobs.put_nowait((text, revision))

    async def finish(self):
        self.jobs.put_nowait(None)
        await self.worker

    async def cancel(self):
        self.worker.cancel()
        await asyncio.gather(self.worker, return_exceptions=True)

    async def produce(self, queue):
        while job := await self.jobs.get():
            text, revision = job
            start = time.monotonic()
            if self.route:
                async with aclosing(
                    native.audio(self.route, text, self.voice)
                ) as source:
                    async for pcm in source:
                        self.timings.setdefault(
                            "synthesisMs", round((time.monotonic() - start) * 1000)
                        )
                        for frame in self.stream.frames(pcm):
                            await queue.put((frame, revision, text))
            else:
                pcm = await asyncio.to_thread(media.synthesize, text, self.voice)
                for frame in self.stream.frames(pcm):
                    await queue.put((frame, revision, text))
            await self.meter(text)
            await queue.put((None, revision, text))

    async def play(self):
        queue = asyncio.Queue(maxsize=10)

        async def produce():
            try:
                await self.produce(queue)
            finally:
                if not asyncio.current_task().cancelling():
                    await queue.put(None)

        task = asyncio.create_task(produce())
        check_at = deadline = 0
        try:
            while item := await queue.get():
                frame, revision, text = item
                if frame is None:
                    deadline += 0.075
                    check_at = 0
                    continue
                await asyncio.sleep(max(0, deadline - time.monotonic() - 0.08))
                if time.monotonic() >= check_at:
                    if not await self.valid(revision, text):
                        await self.send(self.stream.clear())
                        return
                    check_at = time.monotonic() + 0.14
                if "firstAudioMs" not in self.timings:
                    self.timings["firstAudioMs"] = round(
                        (time.monotonic() - self.started) * 1000
                    )
                    frame["timings"] = dict(self.timings)
                await asyncio.wait_for(self.send(frame), 2)
                payload = frame.get("media", {}).get("payload", "")
                padding = len(payload) - len(payload.rstrip("="))
                deadline = (
                    max(deadline, time.monotonic())
                    + (len(payload) * 0.75 - padding) / 32000
                )
            await task
            await asyncio.sleep(max(0, deadline - time.monotonic() - 0.075))
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


async def while_current(parts, current):
    """Keep a single owner for async timeout scopes and cancel stale HTTP requests."""
    from contextlib import aclosing
    from fastapi import HTTPException

    events = asyncio.Queue(maxsize=8)

    async def generate():
        try:
            async with aclosing(parts):
                async for part in parts:
                    await events.put(part)
        finally:
            if not asyncio.current_task().cancelling():
                await events.put(None)

    task = asyncio.create_task(generate())
    try:
        while True:
            try:
                item = await asyncio.wait_for(events.get(), 0.25)
            except TimeoutError:
                if not await current():
                    raise HTTPException(409, "Interrupted")
                continue
            if item is None:
                await task
                return
            yield item
    finally:
        if not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)


class EarlyFinal:
    """Decode once during trailing silence. A resumed utterance invalidates it."""

    def __init__(self):
        self.task = None
        self.language = None
        self.abort = None
        self.quiet = 0
        self.voiced = 0

    def reset(self):
        if self.task:
            self.abort.set()
            self.task.cancel()
        self.task = None
        self.quiet = self.voiced = 0

    def feed(self, pcm, language, preview):
        frame = np.frombuffer(pcm[-640:], dtype="<i2").astype(float)
        if np.max(np.abs(frame)) > 350:
            if self.task:
                self.reset()
            self.quiet = 0
            self.voiced += 1
            return
        self.quiet += 1
        if self.task or self.voiced < 8 or self.quiet != 10:
            return
        preview.reset()
        self.language = language
        self.abort = threading.Event()
        self.task = asyncio.create_task(
            asyncio.to_thread(
                media.stt.transcribe, bytes(pcm), language, self.abort.is_set
            )
        )

    async def finish(self, route, data, language):
        try:
            if (
                self.task
                and language == self.language
                and route.cfg.stt == "Whisper"
                and route.cfg.speed == "Fast"
            ):
                try:
                    value = await self.task
                    if media.usable(value):
                        route.t["overlapMs"] = max(0, (self.quiet - 10) * 20)
                        return value
                except (OSError, ValueError, RuntimeError):
                    pass
        finally:
            self.reset()
        return await route.recognize(data, language)


_preparing = {}


async def prepare_local(cfg, language):
    """Prepare workers in parallel. No conversation content or external action."""
    from . import voice

    voice.prefix(language)

    async def load():
        if cfg.llm != "Ollama":
            return
        if time.monotonic() - _preparing.get(cfg.local, -1000) < 180:
            return
        _preparing[cfg.local] = time.monotonic()
        try:
            async with voice.provider.client() as client:
                await client.post(
                    "/api/generate",
                    json=dict(
                        model=cfg.local,
                        prompt="",
                        keep_alive="10m",
                        stream=False,
                        options={"num_ctx": 2048 if cfg.speed == "Fast" else 4096},
                    ),
                    timeout=8,
                )
        except Exception:
            _preparing.pop(cfg.local, None)

    jobs = [load()]
    if cfg.tts == "Local" and native.available():
        jobs.append(native.warm())
    await asyncio.gather(*jobs, return_exceptions=True)
