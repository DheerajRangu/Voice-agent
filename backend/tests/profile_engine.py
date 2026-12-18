"""Offline synthetic turn benchmark. Run with PYTHONPATH=. from backend."""

import sys, time, resource, asyncio, json, subprocess, re
from types import SimpleNamespace as NS
from test_api import app
from line_check import wer
from app import media, voice, knowledge
from app.db import engine

scripts = [
    (
        "English",
        "English",
        "Our customers ask about deliveries.",
        "I need a website for my shop.",
    ),
    (
        "Hindi",
        "Hindi",
        "हमारे ग्राहक घर से सामान मँगाते हैं।",
        "मुझे अपनी दुकान के लिए वेबसाइट चाहिए।",
    ),
    (
        "Hindi-English",
        "Hindi",
        "हमारे customers घर से orders देते हैं।",
        "मुझे अपनी shop के लिए website चाहिए।",
    ),
    (
        "Telugu",
        "Telugu",
        "మా కస్టమర్లు ఇంటి నుంచే సరుకులు తీసుకుంటారు.",
        "నాకు మా షాపు కోసం వెబ్‌సైట్ కావాలి.",
    ),
    (
        "Telugu-English",
        "Telugu",
        "మా customers ఇంటి నుంచే orders ఇస్తున్నారు.",
        "నాకు online orders కోసం website కావాలి.",
    ),
]
clock = time.perf_counter


def ms(t):
    return round((clock() - t) * 1000, 2)


async def run():
    agent = NS(name="Ananya", objective="Understand business needs")
    for label, lang, question, common in scripts:
        if sys.argv[1:] and label not in sys.argv[1:]:
            continue
        t = clock()
        media.recognizer(media.model_path(lang))
        load = ms(t)
        clips = {s: media.tts.render(s) for s in (question, common)}
        for i in range(30):
            ref = question if i % 5 == 0 else common
            audio = clips[ref]
            r = dict(
                language=label,
                trial=i + 1,
                reference=ref,
                captureDuration=len(audio) / 32,
                loadMs=load if i == 0 else 0,
            )
            try:
                start = clock()
                hyp = media.stt.transcribe(audio, lang)
                r.update(asr=ms(start), hypothesis=hyp, wer=wer(ref, hyp))
                if not media.usable(hyp):
                    raise ValueError()
                turn = voice.Turn(agent_id=1, text=hyp, history=[], language=lang)
                t = clock()
                chosen = voice.choose_language(hyp, lang)
                r.update(languageMs=ms(t), detected=chosen)
                t = clock()
                async with engine.begin() as db:
                    result = await knowledge.answer(
                        db, -1, turn, agent=agent, company="Demo"
                    )
                r.update(lookup=ms(t))
                if result:
                    parts = knowledge.reply(turn, result)
                else:
                    t = clock()
                    voice.messages(turn, agent, "Demo", chosen)
                    r.update(prompt=ms(t))
                    parts = voice.respond(turn, agent, "Demo", voice.provider)
                t = clock()
                async for chunk in parts:
                    event = json.loads(chunk)
                    if "firstTokenMs" in event:
                        r["token"] = event["firstTokenMs"]
                    if "sentence" in event:
                        r.update(
                            phrase=ms(t),
                            reply=event["sentence"],
                            guarded=bool(
                                event.get("guarded")
                                or event.get("roleFallback")
                                or event.get("languageFallback")
                            ),
                        )
                        break
                await parts.aclose()
                before = media._phrase.cache_info().hits
                t = clock()
                pcm = media.synthesize(r["reply"])
                r.update(
                    tts=ms(t),
                    pcmMs=ms(start),
                    hit=media._phrase.cache_info().hits > before,
                )
                if not pcm:
                    raise ValueError()
            except Exception as e:
                r["failure"] = type(e).__name__
            r.update(
                peakBytes=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                swapMiB=float(
                    re.search(
                        r"used = ([0-9.]+)",
                        subprocess.check_output(["sysctl", "vm.swapusage"], text=True),
                    )[1]
                ),
            )
            print(json.dumps(r, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    try:
        asyncio.run(run())
    finally:
        media.recognizer.cache_clear()
