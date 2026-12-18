"""Run from backend with PYTHONPATH=. .venv/bin/python tests/evaluate_api.py.
Uses the private rrex_test database, local ASGI app and fictional inputs only.
"""

import csv, json, uuid
from pathlib import Path
from fastapi.testclient import TestClient
from test_api import app
from test_dialogue import cases, scenario, score


def evaluate():
    results = []
    with TestClient(app) as client:
        client.headers["x-rrex"] = "1"
        uid = uuid.uuid4().hex
        registration = client.post(
            "/api/register",
            json={
                "company": "Demo Studio",
                "name": "Example",
                "email": uid + "@example.org",
                "password": uuid.uuid4().hex,
            },
        )
        registration.raise_for_status()
        client.headers["x-workspace"] = str(registration.json()["org"])
        agent = client.get("/api/workspace").json()["agents"][0]["id"]
        for i, (intent, lang, text) in enumerate(cases(), 1):
            turn = scenario(intent, lang, text)
            turn.agent_id = agent
            response = client.post("/api/voice/turn", json=turn.model_dump())
            response.raise_for_status()
            events = [json.loads(e) for e in response.iter_lines()]
            assert events[-1].get("done"), events
            route = next(
                (
                    e.get("sourceType") or ("guard" if e.get("guarded") else "model")
                    for e in events
                    if "sentence" in e
                ),
                "error",
            )
            results.append(
                dict(
                    id=i,
                    category=intent,
                    initial=turn.language,
                    expected=lang,
                    input=text,
                    route=route,
                    **score(intent, lang, events)
                )
            )
        client.post("/api/logout").raise_for_status()
    path = Path(__file__).resolve().parents[2] / "docs" / "CONVERSATION_RESULTS.csv"
    with path.open("w", encoding="utf-8-sig", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)
    for key in ("accuracy", "language", "role", "relevance"):
        bad = [r["id"] for r in results if not r[key]]
        print(key, len(results) - len(bad), "/", len(results), "failed IDs", bad)
    if not all(all(r.values()) for r in results):
        raise SystemExit(1)


if __name__ == "__main__":
    evaluate()
