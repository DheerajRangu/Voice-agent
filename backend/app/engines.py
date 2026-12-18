"""Account-scoped speech and generation. Cloud access is checked at dispatch."""

import functools
from statistics import median
import asyncio, base64, io, json, os, time, wave, resource
from datetime import datetime, timezone
from typing import Literal
from collections import defaultdict, deque
from contextlib import aclosing
import httpx
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from .db import ai_settings as table, engine
from . import voice, media, adaptive

LANG = {"English": "en-IN", "Telugu": "te-IN", "Hindi": "hi-IN"}
GEM = "https://generativelanguage.googleapis.com/v1beta/models/"
SAR = "https://api.sarvam.ai/"
stats = defaultdict(lambda: deque(maxlen=200))


class Config(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    mode: Literal["Local", "Hybrid", "Cloud"] = "Local"
    llm: Literal["Ollama", "Gemini"] = "Ollama"
    stt: Literal["Whisper", "Sarvam"] = "Whisper"
    tts: Literal["Local", "Sarvam"] = "Local"
    embedding: Literal["BGE-M3"] = "BGE-M3"
    local: Literal["qwen3:1.7b", "qwen3:0.6b"] = "qwen3:1.7b"
    gemini: Literal["gemini-3.1-flash-lite", "gemini-2.5-flash-lite"] = (
        "gemini-3.1-flash-lite"
    )
    speaker: Literal["Auto", "Aman", "Rishi", "Tara"] = "Auto"
    persona: str = Field(default="shubh_enhi_ads", pattern="^[a-z0-9_]{1,64}$")
    language: Literal["Agent", "English", "Hindi", "Telugu"] = "Agent"
    speed: Literal["Fast", "Balanced"] = "Fast"
    pace: float = Field(default=1, ge=0.75, le=1.35)
    tokens: int = Field(default=96, ge=48, le=256)
    limit: int = Field(default=0, ge=0, le=100000)
    enabled: bool = False
    fallback: bool = True

    @model_validator(mode="after")
    def consistent(self):
        flags = [self.llm == "Gemini", self.stt == "Sarvam", self.tts == "Sarvam"]
        if (
            self.mode == "Local"
            and (any(flags) or self.enabled)
            or self.mode == "Cloud"
            and not all(flags)
            or self.mode == "Hybrid"
            and not any(flags)
        ):
            raise ValueError("Incompatible mode")
        return self

    def vendors(self):
        return (["GEMINI"] if self.llm == "Gemini" else []) + (
            ["SARVAM"] if self.stt == "Sarvam" or self.tts == "Sarvam" else []
        )


def key(org, name):
    return os.getenv(f"RREX_{name}_{org}_KEY", "").strip()


def month():
    return datetime.now(timezone.utc).strftime("%Y-%m")


async def read(db, org):
    row = (await db.execute(select(table).where(table.c.org == org))).first()
    return (
        Config(**row.config) if row else Config(),
        row.used if row and row.month == month() else 0,
    )


async def save(db, org, cfg):
    data = cfg.model_dump()
    await db.execute(
        insert(table)
        .values(org=org, config=data, month=month(), used=0)
        .on_conflict_do_update(index_elements=["org"], set_={"config": data})
    )


async def reserve(org, cfg, vendor):
    token = key(org, vendor)
    if not cfg.enabled or not token or vendor not in cfg.vendors():
        raise ValueError("Disabled")
    async with engine.begin() as db:
        row = (
            await db.execute(select(table).where(table.c.org == org).with_for_update())
        ).first()
        period = month()
        if not row or row.config != cfg.model_dump():
            raise ValueError("Settings changed")
        used = row.used if row.month == period else 0
        if used >= cfg.limit:
            raise ValueError("Monthly limit")
        await db.execute(
            update(table).where(table.c.org == org).values(month=period, used=used + 1)
        )
    return token


def client():
    return httpx.AsyncClient(
        trust_env=False,
        timeout=httpx.Timeout(10, connect=3),
        transport=httpx.AsyncHTTPTransport(retries=1, trust_env=False),
    )


def wav(pcm):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as f:
        f.setparams((1, 2, 16000, 0, "NONE", "NONE"))
        f.writeframes(pcm)
    return buf.getvalue()


def decode(data):
    with wave.open(io.BytesIO(data), "rb") as f:
        if f.getparams()[:3] != (1, 2, 16000) or not 0 < f.getnframes() <= 720000:
            raise ValueError()
        return f.readframes(f.getnframes())


async def gemini(cfg, token, messages):
    body = {
        "systemInstruction": {"parts": [{"text": messages[0]["content"]}]},
        "contents": [
            {
                "role": "model" if m["role"] == "assistant" else "user",
                "parts": [{"text": m["content"]}],
            }
            for m in messages[1:]
        ],
        "generationConfig": {
            "maxOutputTokens": cfg.tokens,
            "temperature": 0,
            "thinkingConfig": (
                {"thinkingLevel": "minimal"}
                if cfg.gemini.startswith("gemini-3")
                else {"thinkingBudget": 0}
            ),
        },
    }
    async with client() as c:
        async with c.stream(
            "POST",
            GEM + cfg.gemini + ":streamGenerateContent?alt=sse",
            headers={"x-goog-api-key": token},
            json=body,
        ) as r:
            r.raise_for_status()
            async for line in r.aiter_lines():
                if line.startswith("data:"):
                    event = json.loads(line[5:])
                    if "error" in event:
                        raise ValueError()
                    for candidate in event.get("candidates", [])[:1]:
                        for part in candidate.get("content", {}).get("parts", []):
                            if part.get("text") and not part.get("thought"):
                                yield part["text"]


async def sarvam(token, pcm=None, text=None, lang="English", cfg=None):
    if pcm is not None:
        path = "speech-to-text"
        args = dict(
            files={"file": ("turn.wav", wav(pcm), "audio/wav")},
            data={"model": "saaras:v4", "mode": "codemix", "language_code": LANG[lang]},
        )
    else:
        path = "text-to-speech"
        args = dict(
            json=dict(
                text=text,
                language_code=LANG[lang],
                speaker=cfg.persona,
                model="bulbul:v4-flash",
                pace=cfg.pace,
                speech_sample_rate=16000,
                output_audio_codec="wav",
            )
        )
    async with client() as c:
        r = await c.post(SAR + path, headers={"api-subscription-key": token}, **args)
        r.raise_for_status()
        data = r.json()
        if pcm is not None:
            value = data["transcript"]
            if not isinstance(value, str) or not media.usable(value):
                raise ValueError()
            return value[:600]
        return decode(base64.b64decode(data["audios"][0], validate=True))


errors = (
    httpx.HTTPError,
    ValueError,
    KeyError,
    TypeError,
    IndexError,
    AttributeError,
    wave.Error,
    EOFError,
)


@functools.lru_cache(maxsize=12)
def greeting(org, text, speaker, pace):
    # The first server-written simulation line is immutable. No free-form turn is eligible.
    return media.tts.render(text, speaker, pace)


class Route:
    greeting_text = None

    def __init__(self, org, cfg, timings):
        self.org, self.cfg, self.t = org, cfg, timings
        self.t.update(model="Policy", estimatedINR=0)
        self.local = (
            voice.provider
            if cfg.local == voice.MODEL and cfg.tokens == 96 and cfg.speed == "Fast"
            else voice.Ollama(cfg.local, cfg.tokens, cfg.speed == "Fast")
        )

    def failed(self, stage):
        self.t[stage + "Error"] = True
        if not self.cfg.fallback:
            raise ValueError("Provider unavailable")
        self.t["fallback"] = True

    async def stream(self, messages):
        start = time.monotonic()
        size = 0
        async with aclosing(self.generate(messages)) as chunks:
            async for text in chunks:
                size += len(text)
                self.t["rate"] = round(
                    size / 4 / max(0.001, time.monotonic() - start), 1
                )
                yield text

    async def generate(self, messages):
        if self.cfg.llm == "Gemini" and not adaptive.avoid(
            self.org,
            self.cfg,
            "llm",
            self.t.get("language"),
            len(messages) <= 4 and len(messages[-1]["content"]) < 80,
        ):
            emitted = False
            try:
                token = await reserve(self.org, self.cfg, "GEMINI")
                self.t["model"] = self.cfg.gemini
                self.t["estimatedINR"] += llm_cost(self.cfg)
                async with aclosing(gemini(self.cfg, token, messages)) as chunks:
                    async for text in chunks:
                        emitted = True
                        yield text
                if emitted:
                    return
                raise ValueError()
            except errors as exc:
                adaptive.failure(self.org, "llm", exc, self.t)
                if emitted:
                    raise ValueError("Incomplete cloud generation")
                self.failed("llm")
        self.t["model"] = self.cfg.local
        async with aclosing(self.local.stream(messages)) as chunks:
            async for text in chunks:
                yield text

    async def recognize(self, pcm, language):
        self.t["asrProvider"] = "Whisper"
        if self.cfg.stt == "Sarvam" and not adaptive.avoid(
            self.org, self.cfg, "recognition", language, len(pcm) < 80000
        ):
            try:
                token = await reserve(self.org, self.cfg, "SARVAM")
                self.t["estimatedINR"] += 0.49 * len(pcm) / 1920000
                value = await sarvam(token, pcm=pcm, lang=language)
                self.t["asrProvider"] = "Sarvam"
                return value
            except errors as exc:
                adaptive.failure(self.org, "recognition", exc, self.t)
                self.failed("recognition")
        return await asyncio.to_thread(media.stt.transcribe, pcm, language)

    async def render(self, text, speaker):
        if self.cfg.tts == "Sarvam" and not adaptive.avoid(
            self.org, self.cfg, "synthesis", self.t.get("language"), len(text) < 120
        ):
            try:
                token = await reserve(self.org, self.cfg, "SARVAM")
                self.t["estimatedINR"] += 0.002 * len(text)
                lang = {"en_IN": "English", "hi_IN": "Hindi", "te_IN": "Telugu"}[
                    media.locale(text)
                ]
                return await sarvam(token, text=text, lang=lang, cfg=self.cfg)
            except errors as exc:
                adaptive.failure(self.org, "synthesis", exc, self.t)
                self.failed("synthesis")
        self.t["speechProvider"] = "Local"
        selected = self.cfg.speaker if speaker == "Auto" else speaker
        if self.greeting_text == text and len(text) <= 350:
            return await asyncio.to_thread(
                greeting, self.org, text, selected, self.cfg.pace
            )
        if self.cfg.pace != 1:
            return await asyncio.to_thread(
                media.tts.render, text, selected, self.cfg.pace
            )
        return await asyncio.to_thread(media.synthesize, text, selected)


def llm_cost(cfg):
    return (
        (0.25 + 0.15 if cfg.gemini.startswith("gemini-3") else 0.1 + 0.04) * 85 / 1000
    )


async def check(org, cfg):
    out = {}
    if "Ollama" == cfg.llm or cfg.fallback:
        out["Ollama"] = (
            "Model available"
            if await voice.Ollama(cfg.local).ready()
            else "Model unavailable"
        )
    if cfg.stt == "Whisper" or cfg.fallback:
        out["Whisper"] = (
            "Model files present"
            if all(media.model_path(lang).is_file() for lang in LANG)
            else "Model files missing"
        )
    if cfg.tts == "Local" or cfg.fallback:
        try:
            voices = await asyncio.to_thread(media.voices)
            out["Speech"] = "Installed locales " + ", ".join(
                k for k in ("en_IN", "hi_IN", "te_IN") if k in voices
            )
        except Exception:
            out["Speech"] = "Local voices unavailable"
    for name in cfg.vendors():
        if not cfg.enabled:
            out[name] = "Disabled. No provider request sent."
            continue
        try:
            token = await reserve(org, cfg, name)
            if name == "GEMINI":
                async with client() as c:
                    r = await c.get(GEM + cfg.gemini, headers={"x-goog-api-key": token})
                    r.raise_for_status()
                    if r.json()["name"] != "models/" + cfg.gemini:
                        raise ValueError()
                out[name] = "Model metadata verified. Generation untested."
            else:
                out[name] = "Credentials present. Speech untested."
                if cfg.tts == "Sarvam":
                    await sarvam(token, text="Hello", cfg=cfg)
                    out[name] = "Synthesis verified. Recognition untested."
                if cfg.stt == "Sarvam":
                    if cfg.tts == "Sarvam":
                        token = await reserve(org, cfg, name)
                    sample = await asyncio.to_thread(
                        media.tts.render, "Hello, this is a test."
                    )
                    await sarvam(token, pcm=sample)
                    out[name] = (
                        "Recognition and synthesis verified"
                        if cfg.tts == "Sarvam"
                        else "Recognition verified"
                    )
        except Exception:
            out[name] = (
                "Check incomplete. Verify activation, quota, model and credentials."
            )
    return out


def developer(user):
    return str(user.uid) in os.getenv("RREX_DEVELOPER_IDS", "").split(",")


def record(org, call, t):
    adaptive.observe(org, t)
    stats[org].append((call, dict(t), time.monotonic()))


def dashboard(org):
    rows = list(stats[org])
    usage = resource.getrusage(resource.RUSAGE_SELF)
    last = rows[-1][1] if rows else {}
    selected = [t for key, t, _ in rows if key == rows[-1][0]]
    return dict(
        **adaptive.summary(rows),
        comparison={
            model: dict(samples=len(samples), medianMs=median(samples))
            for model in {t.get("model") for _, t, _ in rows}
            if model
            and (
                samples := [
                    t["firstAudioMs"]
                    for _, t, _ in rows
                    if t.get("model") == model and "firstAudioMs" in t
                ]
            )
        },
        last=last,
        turns=len(rows),
        failures=sum(any(k.endswith("Error") for k in t) for _, t, _ in rows),
        peakMiB=round(
            usage.ru_maxrss / (1048576 if os.uname().sysname == "Darwin" else 1024), 1
        ),
        cpu=round(
            100
            * (usage.ru_utime + usage.ru_stime)
            / max(time.monotonic() - boot, 0.001),
            2,
        ),
        cost=round(sum(t.get("estimatedINR", 0) for t in selected), 5),
        age=round(time.monotonic() - rows[-1][2]) if rows else None,
    )


boot = time.monotonic()


def telemetry(org, call, packet):
    # Accept only bounded numeric observations tied to a specific server turn.
    sequence = packet.get("sequence")
    if type(sequence) != int:
        return
    for key, t, at in reversed(stats[org]):
        if key == call and t.get("sequence") == sequence and time.monotonic() - at < 60:
            for field in ("networkMs", "playbackMs", "totalMs", "cancelMs"):
                value = packet.get(field)
                if type(value) in (int, float) and 0 <= value <= 60000:
                    t.setdefault(field, round(value, 1))
            return
