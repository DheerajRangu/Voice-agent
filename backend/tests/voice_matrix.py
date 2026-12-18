"""Fictional local speech stress profile. No credentials, billing, HTTP ingress or side effects."""

import asyncio, json, time, sys, resource
from pathlib import Path
from types import SimpleNamespace
from contextlib import aclosing
import numpy as np
from app import engines, media, native, voice
from line_check import wer


def elapsed(t):
    return round(1000 * (time.perf_counter() - t))


def render(text, speaker, pace):
    return media.tts.render(text, speaker, pace)


async def measure(label, lang, ref, pcm, row):
    t = time.perf_counter()
    text = await asyncio.to_thread(media.stt.transcribe, pcm, lang)
    row.update(
        asr=elapsed(t),
        hypothesis=text,
        wer=wer(ref, text),
        confidence=getattr(text, "confidence", None),
    )
    if not media.usable(text):
        row["failure"] = "unclear"
        return
    turn = voice.Turn(agent_id=1, language=lang, text=text, history=[])
    route = engines.Route(-1, engines.Config(), row)
    row["detected"] = voice.choose_language(text, lang)
    if media.uncertain(text):
        row["kind"] = "clarify"
        answer = voice.dialogue.LINES["noise"][voice.LANGUAGES.index(row["detected"])]
    else:
        agent = SimpleNamespace(name="Ananya", objective="Understand business needs")
        async with aclosing(voice.respond(turn, agent, "Demo", route)) as parts:
            async for raw in parts:
                event = json.loads(raw)
                if "firstTokenMs" in event:
                    row["token"] = event["firstTokenMs"]
                if "sentence" in event:
                    answer = event["sentence"]
                    row["kind"] = (
                        "policy"
                        if "token" not in row
                        else (
                            "repair"
                            if any(
                                event.get(k)
                                for k in ("roleFallback", "languageFallback", "guarded")
                            )
                            else "generated"
                        )
                    )
                    break
            else:
                row["failure"] = "empty"
                return
    row.update(phrase=elapsed(t) - row["asr"], reply=answer)
    first = time.perf_counter()
    samples = 0
    async with aclosing(native.audio(route, answer, "Auto", cache=False)) as stream:
        async for chunk in stream:
            samples += len(chunk)
            if (
                "pcm" not in row
                and np.max(np.abs(np.frombuffer(chunk, dtype="<i2").astype(float)))
                > 160
            ):
                row.update(pcm=elapsed(t), tts=elapsed(first))
    if "pcm" not in row:
        row["failure"] = "silence"
    row["bytes"] = samples


async def main(count):
    scripts = json.loads(Path(__file__).with_name("voice_samples.json").read_text())
    for label, phrases in scripts.items():
        lang = label.split("-")[0]
        clips = {}
        for i in range(count):
            ref = phrases[i % len(phrases)]
            pace = [1, 0.87, 1.11][(i // 10) % 3]
            speaker = (
                ["Rishi", "Aman", "Tara"][(i // 10) % 3]
                if lang == "English"
                else "Auto"
            )
            noise = [0, 30, 90, 180, 260, 380, 120, 60, 15, 220][(i // 10) % 10]
            row = dict(
                language=label,
                index=i,
                reference=ref,
                pace=pace,
                speaker=speaker,
                noise=noise,
            )
            try:
                key = (ref, speaker, pace)
                if key not in clips:
                    clips[key] = await asyncio.to_thread(render, *key)
                data = np.frombuffer(clips[key], dtype="<i2").astype(float)
                noisy = np.clip(
                    data + np.random.default_rng(i).normal(0, noise, len(data)),
                    -32768,
                    32767,
                ).astype("<i2")
                async with asyncio.timeout(60):
                    await measure(label, lang, ref, noisy.tobytes(), row)
            except Exception as exc:
                row["failure"] = type(exc).__name__
            row["rss"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            print(json.dumps(row, ensure_ascii=False), flush=True)


if __name__ == "__main__":

    async def run():
        try:
            await main(int(sys.argv[1]) if len(sys.argv) > 1 else 100)
        finally:
            await native.shutdown()
            media.recognizer.cache_clear()

    asyncio.run(run())
