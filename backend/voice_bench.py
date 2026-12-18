"""Run with local models only. Times exclude carrier and audio-device latency."""

import asyncio, json, time
from types import SimpleNamespace
from app import media, voice


async def main():
    profile = SimpleNamespace(name="Ananya", objective="Understand business needs")
    for lang, text in [
        ("English", "I run a bakery and our deliveries are often late."),
        ("Telugu", "మా షాపులో ఎక్కువగా పండ్లు అమ్ముతాం."),
        ("Hindi", "हमारी दुकान में मिठाई बिकती है।"),
        ("English", "I manage a small design studio."),
        ("Hindi", "मुझे वेबसाइट चाहिए"),
        ("Telugu", "Naaku website kavali"),
    ]:
        turn = voice.Turn(agent_id=1, text=text, language=lang, history=[])
        start = time.perf_counter()
        events = [
            json.loads(x)
            async for x in voice.respond(turn, profile, "Demo Studio", voice.provider)
        ]
        reply = " ".join(e["sentence"] for e in events if "sentence" in e)
        if not reply:
            raise RuntimeError(events[-1])
        mid = time.perf_counter()
        pcm = media.tts.render(reply)
        end = time.perf_counter()
        print(
            json.dumps(
                dict(
                    language=lang,
                    reply=reply,
                    first_token_ms=next(
                        (e["firstTokenMs"] for e in events if "firstTokenMs" in e), None
                    ),
                    reply_ms=round(1000 * (mid - start)),
                    synthesis_ms=round(1000 * (end - mid)),
                    audio_bytes=len(pcm),
                    voice=media.voices().get(media.locale(reply)),
                    fallback=any(
                        e.get("roleFallback") or e.get("languageFallback")
                        for e in events
                    ),
                ),
                ensure_ascii=False,
            ),
            flush=True,
        )


if __name__ == "__main__":
    asyncio.run(main())
