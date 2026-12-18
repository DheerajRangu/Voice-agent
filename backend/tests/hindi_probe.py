from app import media
import numpy as np
from line_check import wer
import time

model = media.recognizer(media.model_path("Hindi"))
for text in [
    "हमारे ग्राहक घर से सामान मँगाते हैं।",
    "मुझे अपनी दुकान के लिए वेबसाइट चाहिए।",
    "हमारे customers घर से orders देते हैं।",
    "मुझे अपनी shop के लिए website चाहिए।",
    "कृपया मुझे फिर फोन मत करना।",
    "मैं अभी काम कर रहा हूँ।",
]:
    samples = (
        np.frombuffer(media.tts.render(text), dtype="<i2").astype(np.float32) / 32768
    )
    for hint in [
        "",
        "नमस्ते। ग्राहक, दुकान, ऑनलाइन, वेबसाइट, डिलीवरी, प्रोडक्ट, ऑर्डर, बिज़नेस।",
    ]:
        t = time.monotonic()
        hyp = " ".join(
            x.text.strip()
            for x in model.transcribe(
                samples,
                translate=False,
                initial_prompt=hint,
                temperature=0.0,
                temperature_inc=0.0,
                language="hi",
            )
        )
        print(
            bool(hint),
            round(1000 * (time.monotonic() - t)),
            wer(text, hyp),
            hyp[:70],
            flush=True,
        )
