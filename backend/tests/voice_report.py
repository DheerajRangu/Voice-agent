"""Aggregate only fictional local benchmark rows. Run from backend after capture."""

from pathlib import Path
from statistics import mean, median
from collections import Counter
import json, math, sys

root = Path(__file__).resolve().parents[2]
base = root / "docs/voice-next"


def quantiles(values):
    x = sorted(values)
    if not x:
        return None
    return [
        len(x),
        median(x),
        x[math.ceil(0.9 * len(x)) - 1],
        x[math.ceil(0.95 * len(x)) - 1],
    ]


def read(name):
    return [
        json.loads(row) for row in (base / (name + ".jsonl")).read_text().splitlines()
    ]


def summarize(rows):
    output = {}
    for lang in dict.fromkeys(r["language"] for r in rows):
        group = [r for r in rows if r["language"] == lang]
        assert sorted(r["index"] for r in group) == list(range(100))
        measured = [r for r in group if "wer" in r]
        entries = Counter()
        samples = {}
        for r in group:
            if "failure" in r or "pcm" not in r:
                entries["failure"] += 1
                continue
            k = r["kind"]
            if r.get("cacheHit"):
                k = "cached"
            elif r.get("reply", "").casefold().strip() in {
                "thanks.",
                "thank you.",
                "i see.",
                "we understand.",
            }:
                k = "ack"
            elif k == "generated" and not r["reply"].endswith("?"):
                k = "fragment"
            entries[k] += 1
            samples.setdefault(k, []).append(r)
        generated = samples.get("generated", [])
        output[lang] = dict(
            attempts=len(group),
            transcribed=len(measured),
            meanWER=round(100 * mean(r["wer"] for r in measured), 2),
            exact=sum(r["wer"] == 0 for r in measured),
            highConfidenceWrong=sum(
                r["wer"] >= 0.5 and (r.get("confidence") or 0) > 0.7 for r in measured
            ),
            outcomes=entries,
            errors=Counter(r["failure"] for r in group if "failure" in r),
            firstPCM={
                k: quantiles([r["pcm"] for r in batch]) for k, batch in samples.items()
            },
            generatedStages={
                key: quantiles([r[key] for r in generated if key in r])
                for key in ("asr", "token", "phrase", "tts")
            },
            repeatedMax=max(Counter(r["reply"] for r in generated).values(), default=0),
            coldGenerated=quantiles(
                [r["pcm"] for r in generated if r.get("coldVoice")]
            ),
            warmGenerated=quantiles(
                [r["pcm"] for r in generated if r.get("coldVoice") == False]
            ),
        )
    return output


def socket(rows):
    return {
        lang: dict(
            total=quantiles(
                [r["total_ms"] for r in rows if r["label"] == lang and "total_ms" in r]
            ),
            routes=Counter(
                r.get("kind", "unclassified") for r in rows if r["label"] == lang
            ),
        )
        for lang in dict.fromkeys(r["label"] for r in rows)
    }


if __name__ == "__main__":
    stats = summarize(read("matrix"))
    assert len(stats) == 5
    (root / "frontend/src/voice-results.json").write_text(
        json.dumps({k: v["meanWER"] for k, v in stats.items()}, indent=2) + "\n"
    )
    output = {"matrix": stats}
    if "--matrix-only" not in sys.argv:
        for name in ("before", "after", "cache"):
            output[name] = socket(read(name))
    (base / "summary.json").write_text(json.dumps(output, indent=2) + "\n")
    for lang, s in stats.items():
        print(
            lang,
            s["meanWER"],
            s["outcomes"],
            s["firstPCM"].get("generated"),
            s["generatedStages"],
        )
