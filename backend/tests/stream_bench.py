"""Fictional voice-in/audio-out through the authenticated ASGI media socket."""

import base64, time, json, sys
from test_api import app, register, TestClient
from line_check import prompts, wer
from app import media
from app.line import PROFILES


def run(n):
    samples = (
        [
            ("English", "Our customers ask about deliveries."),
            ("Hindi", "हमारे ग्राहक घर से सामान मँगाते हैं।"),
            ("Telugu", "మా కస్టమర్లు ఇంటి నుంచే సరుకులు తీసుకుంటారు."),
            ("Mixed", "మా customers ఇంటి నుంచే orders ఇస్తున్నారు."),
            ("Hindi-English", "हमारे customers घर से orders देते हैं।"),
        ]
        if "--open" in sys.argv
        else prompts
    )
    if "--mixed-cache" in sys.argv:
        samples = [("Hindi-English", "मुझे अपनी दुकान के लिए website चाहिए।")]
    with TestClient(app) as c:
        register(c)
        org = c.headers["x-workspace"]
        for label, text in samples:
            if "--hindi" in sys.argv and label not in ("Hindi", "Hindi-English"):
                continue
            lang = (
                "Telugu"
                if label == "Mixed"
                else "Hindi" if label == "Hindi-English" else label
            )
            agent = c.post(
                "/api/agents", json={"name": "Bench " + label, "language": lang}
            ).json()["id"]
            data = media.tts.render(text)
            for i in range(n):
                key = c.post(
                    "/api/calls", json=dict(direction="Inbound", agent_id=agent)
                ).json()["id"]
                path = f"/api/calls/{key}"
                c.post(path, json={"action": "answer"}).raise_for_status()
                sid = f"sim-{key}"
                partials = 0
                result = {"label": label, "trial": i + 1}
                with c.websocket_connect(
                    f"/api/calls/media/{org}/{key}",
                    headers={"origin": "http://testserver"},
                ) as ws:
                    ws.send_json(
                        dict(
                            event="start",
                            stream_sid=sid,
                            start=dict(
                                stream_sid=sid,
                                call_sid=sid,
                                media_format=dict(
                                    encoding="base64", sample_rate="16000"
                                ),
                            ),
                        )
                    )
                    assert ws.receive_json()["event"] == "ready"
                    t = time.monotonic()
                    for j, (stamp, block) in enumerate(
                        PROFILES["clean"].packets(data), 1
                    ):
                        time.sleep(max(0, t + stamp / 1000 - time.monotonic()))
                        ws.send_json(
                            dict(
                                event="media",
                                stream_sid=sid,
                                media=dict(
                                    chunk=str(j),
                                    payload=base64.b64encode(block).decode(),
                                ),
                            )
                        )
                    end = time.monotonic()
                    if "--silence" in sys.argv:
                        for k in range(1, 22):
                            time.sleep(max(0, end + k * 0.02 - time.monotonic()))
                            ws.send_json(
                                dict(
                                    event="media",
                                    stream_sid=sid,
                                    media=dict(
                                        chunk=str(j + k),
                                        payload=base64.b64encode(bytes(640)).decode(),
                                    ),
                                )
                            )
                    else:
                        time.sleep(0.42)
                    ws.send_json(dict(event="submit", audio=True))
                    while True:
                        event = ws.receive_json()
                        if event["event"] == "partial":
                            partials += 1
                        if event["event"] == "media" and "total_ms" not in result:
                            assert base64.b64decode(event["media"]["payload"])
                            result["total_ms"] = round(1000 * (time.monotonic() - end))
                        if event["event"] in ("ready", "error"):
                            result.update(event.get("timings", {}))
                            if event["event"] == "error":
                                result["error"] = event["text"]
                            break
                c.post(path, json={"action": "end"}).raise_for_status()
                row = next(x for x in c.get("/api/calls").json() if x["id"] == key)
                hyp = next(
                    (x["text"] for x in row["transcript"] if x["by"] == "Caller"), ""
                )
                print(
                    json.dumps(
                        dict(
                            **result,
                            partials=partials,
                            reference=text,
                            transcript=hyp,
                            wer=wer(text, hyp),
                            reply=" ".join(
                                e["text"]
                                for e in row["transcript"][1:]
                                if e["by"] == "AI"
                            ),
                        ),
                        ensure_ascii=False,
                    ),
                    flush=True,
                )


if __name__ == "__main__":
    try:
        run(int(sys.argv[1]) if len(sys.argv) > 1 else 3)
    finally:
        with media.lock:
            media.recognizer.cache_clear()
