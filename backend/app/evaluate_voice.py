"""Opt-in local model smoke check. Never calls a phone or uses customer data."""

import asyncio
import json
import re
from types import SimpleNamespace

from .voice import Message, Turn, provider, respond


async def main():
    if not await provider.ready():
        raise SystemExit("Start Ollama and install the configured local model first.")
    profile = SimpleNamespace(name="Ananya", objective="Understand business needs")
    script = {
        "English": r"[a-zA-Z]",
        "Telugu": r"[\u0c00-\u0c7f]",
        "Hindi": r"[\u0900-\u097f]",
    }
    samples = [
        ("English", "I run a small bakery. I need a website."),
        ("English", "I want to take orders online. What did I say my business was?"),
        ("Telugu", "నా వ్యాపారానికి వెబ్‌సైట్ కావాలి."),
        ("Hindi", "मुझे अपने व्यवसाय के लिए एक वेबसाइट चाहिए।"),
        ("Telugu", "Naaku business kosam website kavali."),
        ("Hindi", "Mujhe ek website chahiye for my bakery."),
        ("English", "Our customers ask about deliveries."),
        ("Hindi", "हमारे ग्राहक घर से सामान मँगाते हैं।"),
        ("Telugu", "మా కస్టమర్లు ఇంటి నుంచే సరుకులు తీసుకుంటారు."),
    ]
    history = []
    failures = 0
    for i, (expected, text) in enumerate(samples):
        turn = Turn(
            agent_id=1, text=text, language="English", history=history if i == 1 else []
        )
        events = [
            json.loads(line)
            async for line in respond(turn, profile, "Example", provider)
        ]
        reply = " ".join(e["sentence"] for e in events if "sentence" in e)
        first = next((e["firstTokenMs"] for e in events if "firstTokenMs" in e), None)
        ok = (
            events[0]["language"] == expected
            and bool(re.search(script[expected], reply))
            and not any(e.get("guarded") or e.get("languageFallback") for e in events)
            and events[-1].get("done")
        )
        print(
            expected,
            "script matched" if ok else "review required",
            "model" if first is not None else "dialogue",
            first,
            events[-1].get("ms"),
            reply or events[-1].get("error"),
            flush=True,
        )
        if not ok:
            failures += 1
        if i == 0 and reply:
            history = [
                Message(role="user", content=text),
                Message(role="assistant", content=reply),
            ]
    print(
        "First token and completion times in ms. Script checks cannot establish accuracy."
    )
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
