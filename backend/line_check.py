"""Loop generated speech through a synthetic line, ASR and local voice engine."""

import time, json, asyncio, resource, sys, re
from app import media, voice
from app.line import PROFILES
from types import SimpleNamespace
from concurrent.futures import ThreadPoolExecutor

prompts = [
    ("English", "I need a website for my shop."),
    ("Hindi", "मुझे अपनी दुकान के लिए वेबसाइट चाहिए।"),
    ("Telugu", "నాకు మా షాపు కోసం వెబ్‌సైట్ కావాలి."),
    ("Mixed", "నాకు online orders కోసం website కావాలి."),
]


def wer(ref, hyp):
    clean = lambda s: re.sub(r"[.?!।,‌-]", "", s.casefold()).split()
    words = clean(ref)
    row = list(range(len(words) + 1))
    for word in clean(hyp):
        prev, row = row, [row[0] + 1]
        for j, w in enumerate(words):
            row.append(min(prev[j + 1] + 1, row[j] + 1, prev[j] + int(w != word)))
    return round(row[-1] / len(words), 3)


async def run(n):
    for label, ref in prompts:
        language = "Telugu" if label == "Mixed" else label
        pcm = media.tts.render(ref)
        t = time.monotonic()
        media.recognizer(media.model_path(language))
        load = round((time.monotonic() - t) * 1000)
        for profile, line in PROFILES.items():
            for i in range(n if profile == "clean" else 1):
                data = line.render(pcm)
                start = time.monotonic()
                ms = lambda: round((time.monotonic() - start) * 1000)
                text = media.stt.transcribe(data, language)
                asr = ms()
                record = dict(
                    language=label,
                    profile=profile,
                    reference=ref,
                    hypothesis=text,
                    wer=wer(ref, text),
                    load_ms=load,
                    asr_ms=asr,
                )
                if media.usable(text):
                    turn = voice.Turn(
                        agent_id=1, language=language, history=[], text=text
                    )
                    async for raw in voice.respond(
                        turn,
                        SimpleNamespace(name="Ananya", objective="Assist"),
                        "Demo",
                        voice.provider,
                    ):
                        event = json.loads(raw)
                        if "firstTokenMs" in event:
                            record["token_ms"] = event["firstTokenMs"]
                        if "sentence" in event:
                            record["answer"] = event["sentence"]
                            audio = media.synthesize(event["sentence"])
                            record.update(
                                first_pcm_ms=ms(),
                                delay_ms=ms() + 420 + line.delay_ms * 2,
                                bytes=len(audio),
                            )
                            break
                usage = resource.getrusage(resource.RUSAGE_SELF)
                record.update(
                    cpu_s=round(usage.ru_utime + usage.ru_stime, 2), rss=usage.ru_maxrss
                )
                print(json.dumps(record, ensure_ascii=False), flush=True)
        if label == "English":
            for workers in [1, 2, 4]:
                t = time.monotonic()
                with ThreadPoolExecutor(workers) as pool:
                    list(
                        pool.map(
                            lambda _: media.stt.transcribe(pcm, language),
                            range(workers),
                        )
                    )
                print(
                    "ASR batch",
                    workers,
                    round((time.monotonic() - t) * 1000),
                    file=sys.stderr,
                )


if __name__ == "__main__":
    asyncio.run(run(int(sys.argv[1]) if len(sys.argv) > 1 else 3))
