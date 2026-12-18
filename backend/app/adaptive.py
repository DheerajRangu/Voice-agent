"""Route only to explicitly configured providers. Samples are process-local."""

import asyncio, time, math, statistics
from collections import defaultdict, deque, Counter
from contextlib import asynccontextmanager
import httpx

latency = defaultdict(lambda: deque(maxlen=16))
cooldown = {}
limits = defaultdict(int)


@asynccontextmanager
async def slot(org, key):
    # One publisher per simulation and at most four per organization on this worker.
    if limits.get((org, key), 0) or limits.get(org, 0) >= 4:
        from fastapi import HTTPException

        raise HTTPException(429, "Audio session busy")
    limits[org] += 1
    limits[org, key] = 1
    try:
        yield
    finally:
        limits.pop((org, key), None)
        limits[org] -= 1
        if not limits[org]:
            limits.pop(org)


def avoid(org, cfg, stage, language, short=False):
    if cfg.mode != "Hybrid" or not cfg.fallback or not cfg.enabled:
        return False
    if cooldown.get((org, stage), 0) > time.monotonic():
        return True
    local = latency.get((org, stage, language, "local"), [])
    cloud = latency.get((org, stage, language, "cloud"), [])
    # Never move requests off device to test a new provider. When local observations
    # exist, prefer them for simple turns if the measured advantage is substantial.
    return (
        short
        and len(local) >= 3
        and len(cloud) >= 3
        and statistics.median(local) * 1.25 < statistics.median(cloud)
    )


def failure(org, stage, exc, timings):
    if isinstance(exc, (httpx.TimeoutException, TimeoutError)):
        timings["timeout"] = True
    if isinstance(exc, (httpx.HTTPError, TimeoutError)):
        cooldown[org, stage] = time.monotonic() + 30


def observe(org, t):
    language = t.get("language")
    if not language:
        return
    for stage, field in (
        ("recognition", "recognitionMs"),
        ("llm", "llmFirstTokenMs"),
        ("synthesis", "synthesisMs"),
    ):
        if (
            field not in t
            or t.get("cacheHit")
            or stage == "recognition"
            and "overlapMs" in t
        ):
            continue
        remote = {
            "recognition": t.get("asrProvider") == "Sarvam",
            "llm": str(t.get("model")).startswith("gemini-"),
            "synthesis": t.get("speechProvider") == "Sarvam",
        }[stage]
        latency[org, stage, language, "cloud" if remote else "local"].append(t[field])


def percentiles(values):
    ordered = sorted(values)
    n = len(ordered)
    if not n:
        return None
    return dict(
        n=n,
        p50=statistics.median(ordered),
        p90=ordered[math.ceil(n * 0.9) - 1],
        p95=ordered[math.ceil(n * 0.95) - 1],
    )


def summary(rows):
    records = [t for _, t, _ in rows]
    audio = [t for t in records if "firstAudioMs" in t]
    groups = {}
    for t in audio:
        kind = t.get("kind", "other")
        bucket = (
            "cached"
            if t.get("cacheHit")
            else (
                "cold voice"
                if t.get("coldVoice")
                else "warm voice" if "coldVoice" in t else "uncached"
            )
        )
        label = f'{t.get("language","unknown")} · {kind} · {bucket}'
        groups.setdefault(label, []).append(t["firstAudioMs"])
    return dict(
        totalDistribution={
            label: percentiles(
                [
                    t["totalMs"]
                    for t in audio
                    if "totalMs" in t
                    and t.get("kind") == label
                    and not t.get("cacheHit")
                ]
            )
            for label in ("generated", "policy", "repair", "clarify", "knowledge")
        },
        distribution={k: percentiles(v) for k, v in groups.items()},
        providers=dict(
            Counter(
                t[k]
                for t in records
                for k in ("model", "speechProvider", "asrProvider")
                if k in t
            )
        ),
        cachePercent=(
            round(100 * sum(bool(t.get("cacheHit")) for t in audio) / len(audio), 1)
            if audio
            else None
        ),
        timeoutCount=sum(bool(t.get("timeout")) for t in records),
        failedTurns=sum(
            any(k.endswith("Error") and v for k, v in t.items()) for t in records
        ),
    )
