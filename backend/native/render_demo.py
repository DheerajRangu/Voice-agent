"""Render only the fixed public Studio demo lines with the installed local worker."""

import asyncio
import json
from pathlib import Path
from app.telugu_tts import Worker, Speech, VOICES

src = Path(__file__).resolve().parents[2] / "frontend/src"


async def main():
    lines = json.loads((src / "teluguDemo.json").read_text())
    folder = src / "generated-telugu"
    folder.mkdir(exist_ok=True)
    worker = Worker()
    try:
        for voice in VOICES:
            for key, text in lines.items():
                audio = await worker.render(Speech(voice=voice, text=text))
                (folder / f"{voice}-{key}.wav").write_bytes(audio)
                print(voice, key, len(audio), flush=True)
    finally:
        await worker.close()


if __name__ == "__main__":
    asyncio.run(main())
