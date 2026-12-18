"""Synthetic and isolated tests. No provider connections."""

import asyncio
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock
import httpx, pytest
from fastapi import HTTPException
from test_api import app, register, TestClient
from app import adaptive, engines, media, memory, native, voice
from app.db import engine


def test_private_memory():
    asyncio.run(engine.dispose(close=False))
    path = "/api/voice/preferences"
    with TestClient(app, client=("192.0.2.201", 50000)) as c:
        assert c.get(path).status_code in (401, 403)
        register(c)
        old = c.cookies
        org = c.headers["x-workspace"]
        assert c.get(path).json()["days"] == 0
        assert c.put(path, json={"days": 2}).status_code == 422
        assert c.put(path, json={"days": 1, "topics": ["secret"]}).status_code == 422
        fields = dict(days=7, language="Hindi", tone="Casual", remember_topics=True)
        assert c.put(path, json=fields).json()["expires"]
        first = dict(old)
        c.cookies.clear()
        register(c)
        assert c.get(path).json()["days"] == 0
        c.cookies.clear()
        c.cookies.update(first)
        c.headers["x-workspace"] = org
        assert c.get(path).json()["tone"] == "Casual"
        assert c.put(path, json={"days": 0}).json()["expires"] is None
        assert not c.get(path).json()["remember_topics"]


def test_topics_and_context():
    assert memory.labels("Call Anil about deliveries at 12345") == ["deliveries"]
    h = [
        voice.Message(role="user", content=s)
        for s in ["actually payments", "unrelated", "orders", "other"] + ["yes"] * 4
    ]
    selected = memory.select_context(h, "orders")
    assert selected == [h[0], h[2], *h[-4:]]


@pytest.mark.parametrize(
    "text,lang",
    [
        ("Bro, repu morning na schedule enti?", "Telugu"),
        ("Naku ee topic ardham kaledu, simple ga explain cheyyi.", "Telugu"),
        ("Kal morning mujhe yaad dilana.", "Hindi"),
        ("मेरी bakery है", "Hindi"),
        ("నా bakery ఉంది", "Telugu"),
    ],
)
def test_mixed(text, lang):
    assert voice.choose_language(text, "English") == lang
    assert set(voice.segments(text, "English")) == {"English", lang}


def test_low_confidence():
    assert media.uncertain(
        media.Transcript("book", [NS(probability=0.8), NS(probability=0.2)])
    )
    assert not media.uncertain(media.Transcript("book", []))


def test_slots():
    async def run():
        async with adaptive.slot(-55, 2):
            with pytest.raises(HTTPException) as e:
                async with adaptive.slot(-55, 2):
                    pytest.fail()
            assert e.value.status_code == 429
            async with adaptive.slot(-56, 2):
                pass
        assert -55 not in adaptive.limits

    asyncio.run(run())


def test_route_observations():
    cfg = NS(mode="Hybrid", enabled=True, fallback=True)
    for _ in range(3):
        for model, value in [("gemini-x", 500), ("local", 100)]:
            adaptive.observe(
                -100, dict(language="Hindi", model=model, llmFirstTokenMs=value)
            )
    assert adaptive.avoid(-100, cfg, "llm", "Hindi", True)
    assert not adaptive.avoid(-100, cfg, "llm", "Hindi")
    t = {}
    adaptive.failure(-100, "llm", httpx.ReadTimeout("slow"), t)
    assert t["timeout"] and adaptive.avoid(-100, cfg, "llm", "Hindi")
    cfg.fallback = False
    assert not adaptive.avoid(-100, cfg, "llm", "Hindi")


def test_bounded_metrics():
    engines.record(
        -90, 9, dict(kind="generated", sequence=1, firstAudioMs=10, language="Hindi")
    )
    engines.telemetry(-90, 8, dict(sequence=1, totalMs=105))
    engines.telemetry(
        -90,
        9,
        dict(
            sequence=1, totalMs=44, networkMs=-1, cancelMs=float("inf"), text="secret"
        ),
    )
    result = engines.dashboard(-90)
    assert result["totalDistribution"]["generated"]["p95"] == 44
    assert (
        "secret" not in str(result)
        and "cancelMs" not in result["last"]
        and "networkMs" not in result["last"]
    )


@pytest.mark.parametrize("sent", [True, False])
def test_native_fallback_only_before_audio(monkeypatch, sent):
    async def chunks(*args):
        if sent:
            yield b"first"
        raise ValueError()

    monkeypatch.setattr(native, "available", lambda: True)
    monkeypatch.setattr(native, "worker", lambda: NS(ready=True, chunks=chunks))
    route = engines.Route(42, engines.Config(), {})
    route.render = AsyncMock(return_value=b"fallback")

    async def run():
        stream = native.audio(route, "My bakery", "Auto")
        if sent:
            assert await anext(stream) == b"first"
            with pytest.raises(ValueError):
                await anext(stream)
            route.render.assert_not_called()
        else:
            assert await anext(stream) == b"fallback"

    asyncio.run(run())


def test_private_pcm_never_cached(monkeypatch):
    calls = []

    async def chunks(name, text, pace):
        calls.append(name)
        yield b"abc"
        yield b"xyz"

    monkeypatch.setattr(native, "available", lambda: True)
    monkeypatch.setattr(native, "worker", lambda: NS(ready=True, chunks=chunks))
    monkeypatch.setattr(native, "_cache", native.OrderedDict())

    async def run():
        for org in (1, 2):
            for text in ("My name is Anil", voice.SAFE[0]):
                route = engines.Route(org, engines.Config(), {})
                assert (
                    b"".join([x async for x in native.audio(route, text, "Auto")])
                    == b"abcxyz"
                )

    asyncio.run(run())
    assert len(calls) == 3


@pytest.mark.parametrize(
    "text",
    [
        "మేమే ఎలాంటి సరుకులు సర్ద్తామ్?",
        "आपके में हमारी छोटी सी टीम है?",
        "मेरे ग्राहक कैसे भुगतान करेंगे?",
    ],
)
def test_customer_role_guard(text):
    turn = voice.Turn(text="I run a shop", history=[], agent_id=1, language="English")
    assert voice.invalid_reply(turn, text)


def test_echo():
    from app.telephony import echo

    history = [dict(by="AI", text="Could I have your name?")]
    assert echo("could I have your name", history)
    assert not echo("I never gave my name", history)


def test_expired_topics_and_private_data():
    from app.db import preferences as p
    from sqlalchemy import func

    asyncio.run(engine.dispose(close=False))
    with TestClient(app, client=("192.0.2.201", 50000)) as client:
        register(client)
        path = "/api/voice/preferences"
        org = int(client.headers["x-workspace"])
        agent = client.get("/api/workspace").json()["agents"][0]["id"]
        client.put(path, json=dict(days=1, remember_topics=True)).raise_for_status()
        response = client.post(
            "/api/voice/turn",
            json=dict(
                agent_id=agent,
                language="English",
                text="I need a website for Anil",
                history=[],
            ),
        )
        response.raise_for_status()
        result = client.get(path).json()
        assert "Anil" not in str(result) and result["topics"] == ["websites"]

        async def expire():
            async with engine.begin() as db:
                await db.execute(
                    p.update().where(p.c.org == org).values(expires=func.now())
                )

        client.portal.call(expire)
        assert client.get(path).json()["topics"] == []


def test_uncertain_audio_does_not_act(monkeypatch):
    import base64
    from app import realtime

    asyncio.run(engine.dispose(close=False))
    monkeypatch.setattr(media, "prepare", lambda *_: None)
    monkeypatch.setattr(realtime, "prepare_local", AsyncMock())
    monkeypatch.setattr(
        media.stt,
        "transcribe",
        lambda *_: media.Transcript("stop calling", [NS(probability=0.1)]),
    )

    async def frames(route, text, speaker):
        assert text == voice.dialogue.LINES["noise"][0]
        yield bytes(640)

    monkeypatch.setattr(native, "audio", frames)
    with TestClient(app, client=("192.0.2.201", 50000)) as client:
        register(client)
        org = client.headers["x-workspace"]
        agent = client.get("/api/workspace").json()["agents"][0]["id"]
        key = client.post(
            "/api/calls", json=dict(direction="Inbound", agent_id=agent)
        ).json()["id"]
        path = f"/api/calls/{key}"
        client.post(path, json={"action": "answer"}).raise_for_status()
        sid = f"sim-{key}"
        with client.websocket_connect(
            f"/api/calls/media/{org}/{key}", headers={"origin": "http://testserver"}
        ) as ws:
            ws.send_json(
                dict(
                    event="start",
                    stream_sid=sid,
                    start=dict(
                        stream_sid=sid,
                        call_sid=sid,
                        media_format=dict(encoding="base64", sample_rate="16000"),
                    ),
                )
            )
            assert ws.receive_json()["event"] == "ready"
            ws.send_json(
                dict(
                    event="media",
                    stream_sid=sid,
                    media=dict(
                        chunk="1", payload=base64.b64encode(bytes(640)).decode()
                    ),
                )
            )
            ws.send_json(dict(event="submit", audio=True))
            assert [ws.receive_json()["event"] for _ in range(3)] == [
                "processing",
                "processing",
                "media",
            ]
            assert ws.receive_json()["timings"]["kind"] == "clarify"
        client.post(path, json={"action": "end"}).raise_for_status()
        row = client.get("/api/calls").json()[0]
        assert row["status"] == "Completed"
        assert all(e["by"] != "Caller" for e in row["transcript"])


def test_neural_speech_access(monkeypatch):
    from app import telugu_tts

    asyncio.run(engine.dispose(close=False))
    with TestClient(app, client=("192.0.2.202", 50000)) as client:
        path = "/api/voice/telugu"
        payload = {"text": "మీ website ఎలా ఉంది?", "voice": "Sravani"}
        assert client.post(path, headers={"x-rrex": "1"}, json=payload).status_code in (
            401,
            403,
        )
        register(client)
        assert (
            client.post(path, json={**payload, "voice": "../other"}).status_code == 422
        )
        monkeypatch.setattr(telugu_tts, "available", lambda: False)
        assert client.post(path, json=payload).status_code == 503
        monkeypatch.setattr(telugu_tts, "available", lambda: True)
        monkeypatch.setattr(app.state.telugu, "render", AsyncMock(return_value=b"test"))
        response = client.post(path, json=payload)
        assert (
            response.content == b"test"
            and "no-store" in response.headers["cache-control"]
        )
