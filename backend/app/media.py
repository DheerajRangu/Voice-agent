"""Local speech providers and Exotel AgentStream framing. No network dialing."""

import asyncio
import os
import base64
import re
import functools
import shutil
import subprocess
import tempfile
import threading
import wave
from pathlib import Path
from typing import Protocol
import numpy as np

MODELS = Path(__file__).resolve().parents[1] / ".models"
DEFAULT_MODEL = "ggml-tiny.bin"
PREFERRED = {"Hindi": "ggml-small-q5_1.bin", "Telugu": "ggml-large-v3-turbo-q5_0.bin"}


def model_path(language):
    override = os.environ.get("RREX_WHISPER_MODEL")
    if override:
        return MODELS / override
    preferred = MODELS / PREFERRED.get(language, DEFAULT_MODEL)
    return preferred if preferred.is_file() else MODELS / DEFAULT_MODEL


lock = threading.Lock()


class SpeechToTextProvider(Protocol):
    def transcribe(self, pcm: bytes, language: str, abort=None) -> str: ...


class TextToSpeechProvider(Protocol):
    def render(self, text: str) -> bytes: ...


@functools.lru_cache(maxsize=2)
def recognizer(path):
    from pywhispercpp.model import Model

    if not path.is_file():
        raise RuntimeError("Missing local speech model")
    return Model(
        str(path),
        n_threads=3,
        print_progress=False,
        print_realtime=False,
        print_timestamps=False,
        no_context=True,
    )


def usable(text):
    if not text.strip() or not any(c.isalpha() for c in text):
        return False
    # Reject obvious decoder artifacts before they can reach lead actions.
    return not re.search(
        r"([^\s\d])\1{6,}|[\u0400-\u052f\u0600-\u06ff\u3040-\u30ff\u3400-\u9fff]|\[(?:music|silence|blank_audio|inaudible|noise)\]",
        text,
        re.I,
    )


def looping(text):
    words = re.sub(r"[.,!?।]", "", text.casefold()).split()
    return (
        any(words[i : i + 1] * 4 == words[i : i + 4] for i in range(len(words) - 3))
        or "�" in text
    )


class Transcript(str):
    def __new__(cls, value, segments):
        item = super().__new__(cls, value)
        scores = [float(getattr(s, "probability", np.nan)) for s in segments]
        item.confidence = min((n for n in scores if np.isfinite(n)), default=None)
        return item


def uncertain(value):
    score = getattr(value, "confidence", None)
    return score is not None and score < 0.27


class Whisper:
    def transcribe(self, pcm, language, abort=None):
        samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
        if len(samples) < 4000 or np.max(np.abs(samples)) < 0.02:
            return ""
        with lock:
            if abort and abort():
                return ""
            path = model_path(language)
            hint = language == "Telugu" and path.name == PREFERRED["Telugu"]
            result = recognizer(path).transcribe(
                samples,
                abort_callback=abort,
                extract_probability=True,
                translate=False,
                initial_prompt=(
                    "తెలుగు, వ్యాపారం, షాపు, ఆన్‌లైన్, వెబ్‌సైట్, సేవలు, ధర, మీటింగ్, కావాలి."
                    if hint
                    else ""
                ),
                temperature=0.0,
                temperature_inc=0.0 if hint or language == "Hindi" else 0.2,
                language={"English": "en", "Telugu": "te", "Hindi": "hi"}[language],
            )
            transcript = " ".join(s.text.strip() for s in result).strip()[:600]
            if language == "Hindi" and looping(transcript) and not (abort and abort()):
                retry = recognizer(path).transcribe(
                    samples,
                    abort_callback=abort,
                    extract_probability=True,
                    translate=False,
                    initial_prompt="नमस्ते। ग्राहक, दुकान, ऑनलाइन, वेबसाइट, डिलीवरी, प्रोडक्ट, ऑर्डर, बिज़नेस।",
                    temperature=0.0,
                    temperature_inc=0.0,
                    language="hi",
                )
                result = retry
                transcript = " ".join(s.text.strip() for s in retry).strip()[:600]
            if looping(transcript):
                return ""
        # Discard adjacent identical full questions from looped audio only.
        return Transcript(re.sub(r"(.{12,}?\?)(?:\s+\1)+", r"\1", transcript), result)


@functools.lru_cache(maxsize=1)
def voices():
    lines = subprocess.check_output(
        ["say", "-v", "?"], timeout=5, text=True
    ).splitlines()
    installed = {}
    for row in lines:
        match = re.match(r"(.+?)\s+(te_IN|hi_IN|en_IN)\s+", row)
        if match:
            installed.setdefault(match[2], match[1])
            installed[match[1].split(" (")[0]] = match[1]
    return installed


def locale(text):
    if re.search("[అ-౿]", text):
        return "te_IN"
    if re.search("[ऀ-ॿ]", text):
        return "hi_IN"
    return "en_IN"


class MacSpeech:
    def render(self, text, speaker="Auto", pace=1):
        tool = shutil.which("say")
        if not tool:
            raise RuntimeError("No local voice installed")
        selected = voices().get(locale(text))
        if speaker in {"Aman", "Rishi", "Tara"} and locale(text) == "en_IN":
            selected = voices().get(speaker, selected)
        args = ["-v", selected] if selected else []
        args += ["-r", str(round((158 if "?" in text else 166) * pace))]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "reply.wav"
            subprocess.run(
                [tool, *args, "-o", str(path), "--data-format=LEI16@16000", "-f", "-"],
                input=text.replace("[", "").replace("]", "").encode(),
                timeout=15,
                check=True,
                stderr=subprocess.DEVNULL,
            )
            with wave.open(str(path)) as audio:
                if (
                    audio.getnchannels(),
                    audio.getsampwidth(),
                    audio.getframerate(),
                ) != (1, 2, 16000):
                    raise ValueError()
                return audio.readframes(16000 * 45)


# Only shared, fixed phrases can enter this cache. Neither caller data nor
# document passages may be retained for cross-session playback.
@functools.lru_cache(maxsize=24)
def _phrase(text):
    return tts.render(text)


def fixed(text):
    from .voice import SAFE
    from .dialogue import LINES

    return text in SAFE or any(
        text in LINES[k]
        for k in (
            "confirm_site",
            "fulfilment",
            "site",
            "interest",
            "orders",
            "budget",
            "shop",
            "detail",
            "wait",
            "scope",
            "human",
            "stop",
            "decline",
            "callback",
            "more",
        )
    )


def synthesize(text, speaker="Auto"):
    if speaker != "Auto" and isinstance(tts, MacSpeech) and locale(text) == "en_IN":
        return tts.render(text, speaker)
    if fixed(text):
        return _phrase(text)
    return tts.render(text)


_warming = set()


def prepare(language):
    """Start optional local providers before the first utterance, once per worker."""
    path = model_path(language)
    if path in _warming:
        return

    async def warm():
        if shutil.which("say"):
            await asyncio.gather(asyncio.to_thread(voices), return_exceptions=True)
        if path.is_file():

            def load():
                with lock:
                    recognizer(path)

            await asyncio.gather(asyncio.to_thread(load), return_exceptions=True)
        from . import native

        if shutil.which("say") and not native.available():
            from .voice import LANGUAGES, SAFE

            await asyncio.gather(
                asyncio.to_thread(synthesize, SAFE[LANGUAGES.index(language)]),
                return_exceptions=True,
            )

    _warming.add(path)
    task = asyncio.create_task(warm())
    _jobs.add(task)
    task.add_done_callback(_jobs.discard)
    task.add_done_callback(lambda _: _warming.discard(path))


_jobs = set()


stt: SpeechToTextProvider = Whisper()
tts: TextToSpeechProvider = MacSpeech()


class AgentStream:
    """Strict start, media, clear and stop subset for authenticated local replay."""

    def __init__(self, sid):
        self.sid = sid
        self.rate = 0
        self.chunk = 0

    def read(self, event):
        if event.get("stream_sid") != self.sid:
            raise ValueError("Wrong stream")
        kind = event["event"]
        if kind == "start" and not self.rate:
            start = event["start"]
            fmt = start["media_format"]
            if (
                start["stream_sid"] != self.sid
                or start["call_sid"] != self.sid
                or fmt["encoding"] != "base64"
                or fmt["sample_rate"] not in ("8000", "16000", "24000")
            ):
                raise ValueError()
            self.rate = int(fmt["sample_rate"])
            return b""
        if not self.rate or kind != "media":
            raise ValueError()
        media = event["media"]
        index = int(media["chunk"])
        if index <= self.chunk or len(media["payload"]) > 1280:
            raise ValueError()
        data = base64.b64decode(media["payload"], validate=True)
        if len(data) != self.rate // 25:
            raise ValueError()
        self.chunk = index
        return data

    def frames(self, pcm):
        size = self.rate // 5
        for i in range(0, len(pcm), size):
            yield {
                "event": "media",
                "stream_sid": self.sid,
                "media": {"payload": base64.b64encode(pcm[i : i + size]).decode()},
            }

    def clear(self):
        return {"event": "clear", "stream_sid": self.sid}
