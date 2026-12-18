"""Offline synthetic loopback. No microphone or persistent audio files."""

import time
from app.media import stt, tts, voices, locale

for language, sample in [
    ("English", "What are your support hours?"),
    ("Hindi", "मुझे अपनी दुकान के लिए वेबसाइट चाहिए।"),
    ("Telugu", "నాకు మా షాపు కోసం వెబ్‌సైట్ కావాలి."),
]:
    pcm = tts.render(sample)
    start = time.perf_counter()
    reply = stt.transcribe(pcm, language)
    print(
        language,
        voices().get(locale(sample)),
        round((time.perf_counter() - start) * 1000),
        "ms",
        repr(reply),
        flush=True,
    )
