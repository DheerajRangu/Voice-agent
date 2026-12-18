"""Opt-in, loopback-only transcription for the local Studio test page."""

import asyncio
import os
import threading
import time
from collections import deque

from fastapi import APIRouter, HTTPException, Request

from . import media, voice, telugu_asr

router = APIRouter()
recent = deque(maxlen=30)
decoder = threading.Lock()


def allowed(request: Request) -> bool:
    host = request.headers.get("host")
    return bool(
        os.getenv("RREX_STUDIO_MIC") == "1"
        and not os.getenv("APP_ORIGIN")
        and request.client
        and request.client.host in ("127.0.0.1", "::1")
        and host in ("localhost:5173", "127.0.0.1:5173")
        and request.headers.get("origin") == f"http://{host}"
        and request.headers.get("sec-fetch-site") == "same-origin"
        and request.headers.get("x-rrex") == "1"
    )


@router.post("/studio-input/check")
async def check(request: Request):
    if allowed(request) and telugu_asr.available():
        return {
            "languages": [
                lang
                for lang in voice.LANGUAGES
                if lang == "Telugu" or media.model_path(lang).is_file()
            ],
            "teluguEngine": "Hima",
        }
    return {
        "languages": (
            [lang for lang in voice.LANGUAGES if media.model_path(lang).is_file()]
            if allowed(request)
            else []
        )
    }


def decode(data, language, cancel):
    if not decoder.acquire(blocking=False):
        raise HTTPException(429, "Recognizer busy")
    try:
        return media.stt.transcribe(data, language, cancel.is_set)
    finally:
        decoder.release()


async def transcribe(request, data, language, cancel):
    if language == "Telugu" and telugu_asr.available():
        try:
            value = await request.app.state.telugu_asr.transcribe(data)
            if media.usable(value) and not media.looping(value):
                return value, "Hima"
            return "", "Hima"
        except BlockingIOError:
            raise HTTPException(429, "Recognizer busy") from None
        except (OSError, ValueError, EOFError):
            # Model failed before a transcript. Never infer a cloud fallback.
            pass
    return await asyncio.to_thread(decode, data, language, cancel), "Whisper"


@router.post("/studio-input/recognize")
async def recognize(request: Request, language: voice.Language):
    if not allowed(request):
        raise HTTPException(403, "Local Studio only")
    if request.headers.get("content-type") != "application/octet-stream":
        raise HTTPException(415, "Expected PCM16")
    data = await request.body()
    if not 8000 <= len(data) <= 416000 or len(data) % 640:
        raise HTTPException(400, "Expected 20 ms frames of 16 kHz mono PCM")
    now = time.monotonic()
    if len(recent) == recent.maxlen and now - recent[0] < 60:
        raise HTTPException(429, "Too many attempts")
    recent.append(now)
    cancel = threading.Event()
    try:
        async with asyncio.timeout(18):
            task = asyncio.create_task(transcribe(request, data, language, cancel))
            try:
                while not task.done():
                    await asyncio.wait([task], timeout=0.2)
                    if await request.is_disconnected():
                        raise HTTPException(499, "Disconnected")
                text, provider = await task
            finally:
                cancel.set()
                if not task.done():
                    task.cancel()
                await asyncio.gather(task, return_exceptions=True)
    except (TimeoutError, RuntimeError, ValueError, OSError):
        raise HTTPException(503, "Local recognition unavailable") from None
    result = {"text": text if media.usable(text) and not media.uncertain(text) else ""}
    if language == "Telugu" and telugu_asr.available():
        result["engine"] = provider
    return result
